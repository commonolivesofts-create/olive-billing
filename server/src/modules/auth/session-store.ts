import session from "express-session";
import type { SessionData } from "express-session";
import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { withTransaction } from "../../database/transaction.js";
import type { SessionPolicy } from "./session.types.js";

type Done = (error?: unknown) => void;
interface StoredSession extends RowDataPacket {
  session_data: string;
  user_id: string | null;
}
interface UserRow extends RowDataPacket {
  password_hash: string;
  is_active: number;
}
const live =
  "idle_expires_at > UTC_TIMESTAMP(3) AND absolute_expires_at > UTC_TIMESTAMP(3)";
const validId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id);
const validUser = (id: string) =>
  /^[1-9][0-9]{0,19}$/.test(id) && BigInt(id) <= 18446744073709551615n;
function validate(id: string, data: SessionData): void {
  if (!validId(id) || (data.userId !== undefined && !validUser(data.userId))) {
    throw new Error("Invalid session identity");
  }
}
function finish(promise: Promise<unknown>, callback?: Done): void {
  void promise.then(
    () => callback?.(),
    () => callback?.(new Error("Session persistence failed")),
  );
}

/** Explicit reservation is required before the first Express save. Never upsert. */
export class MariaDbSessionStore extends session.Store {
  private readonly idleUs: number;
  private readonly absoluteUs: number;
  constructor(policy: SessionPolicy) {
    super();
    if (
      !Number.isSafeInteger(policy.idleMs) ||
      !Number.isSafeInteger(policy.absoluteMs) ||
      policy.idleMs <= 0 ||
      policy.absoluteMs < policy.idleMs ||
      policy.absoluteMs > 604800000
    ) {
      throw new Error("Invalid session policy");
    }
    this.idleUs = policy.idleMs * 1000;
    this.absoluteUs = policy.absoluteMs * 1000;
  }

  /** Call once for a fresh server-generated SID, before exposing it to a client.
   * Authenticated reservations require the hash observed during password verification.
   * Never call this to recover a missing/expired session or on an existing SID.
   */
  async reserve(
    id: string,
    data: SessionData,
    verifiedPasswordHash?: string,
  ): Promise<void> {
    validate(id, data);
    await withTransaction(async (connection) => {
      if (data.userId !== undefined) {
        const [users] = await connection.execute<UserRow[]>(
          "SELECT password_hash, is_active FROM users WHERE id = ? FOR UPDATE",
          [data.userId],
        );
        if (
          !verifiedPasswordHash ||
          users.length !== 1 ||
          users[0].is_active !== 1 ||
          users[0].password_hash !== verifiedPasswordHash
        )
          throw new Error("Authentication changed");
      }
      await connection.execute(
        `INSERT INTO sessions (id, user_id, session_data, idle_expires_at, absolute_expires_at)
         VALUES (?, ?, ?, TIMESTAMPADD(MICROSECOND, ?, UTC_TIMESTAMP(3)),
         TIMESTAMPADD(MICROSECOND, ?, UTC_TIMESTAMP(3)))`,
        [
          id,
          data.userId ?? null,
          JSON.stringify(data),
          this.idleUs,
          this.absoluteUs,
        ],
      );
    });
  }

  get(
    id: string,
    callback: (error: unknown, data?: SessionData | null) => void,
  ): void {
    void withTransaction(async (connection) => {
      if (!validId(id)) return null;
      const [rows] = await connection.execute<StoredSession[]>(
        `SELECT session_data, user_id FROM sessions WHERE id = ? AND ${live}`,
        [id],
      );
      if (!rows.length) return null;
      const data = JSON.parse(rows[0].session_data) as SessionData;
      if (
        !data ||
        typeof data !== "object" ||
        !data.cookie ||
        (data.userId ?? null) !== rows[0].user_id
      )
        throw new Error("Invalid stored session");
      validate(id, data);
      return data;
    }).then(
      (data) => callback(null, data),
      () => callback(new Error("Session retrieval failed")),
    );
  }

  set(id: string, data: SessionData, callback?: Done): void {
    finish(
      withTransaction(async (connection) => {
        validate(id, data);
        const [result] = await connection.execute<ResultSetHeader>(
          `UPDATE sessions SET session_data = ?, idle_expires_at = LEAST(absolute_expires_at,
         TIMESTAMPADD(MICROSECOND, ?, UTC_TIMESTAMP(3)))
         WHERE id = ? AND user_id <=> ? AND ${live}`,
          [JSON.stringify(data), this.idleUs, id, data.userId ?? null],
        );
        if (result.affectedRows !== 1)
          throw new Error("Session no longer valid");
      }),
      callback,
    );
  }

  touch(id: string, data: SessionData, callback?: Done): void {
    finish(
      withTransaction(async (connection) => {
        validate(id, data);
        await connection.execute(
          `UPDATE sessions SET idle_expires_at = LEAST(absolute_expires_at,
         TIMESTAMPADD(MICROSECOND, ?, UTC_TIMESTAMP(3)))
         WHERE id = ? AND user_id <=> ? AND ${live}`,
          [this.idleUs, id, data.userId ?? null],
        );
      }),
      callback,
    );
  }
  /** Delete a session within the caller's transaction. */
  async destroyInTransaction(
    connection: PoolConnection,
    sessionId: string,
    userId: string,
  ): Promise<void> {
    if (!validId(sessionId) || !validUser(userId)) {
      throw new Error("Invalid session identity");
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `DELETE FROM sessions
       WHERE id = ? AND user_id = ?
       AND ${live}`,
      [sessionId, userId],
    );

    if (result.affectedRows !== 1) {
      throw new Error("Session no longer valid");
    }
  }
  destroy(id: string, callback?: Done): void {
    finish(
      withTransaction(async (connection) => {
        if (!validId(id)) throw new Error("Invalid session identity");
        await connection.execute("DELETE FROM sessions WHERE id = ?", [id]);
      }),
      callback,
    );
  }

  /** Caller MUST hold the users row lock and update the password hash in this
   * same transaction before commit. This serializes against reserve(). */
  async revokeUserSessions(
    connection: PoolConnection,
    userId: string,
  ): Promise<void> {
    if (!validUser(userId)) throw new Error("Invalid user identity");
    await connection.execute("DELETE FROM sessions WHERE user_id = ?", [
      userId,
    ]);
  }

  async cleanupExpiredSessions(): Promise<number> {
    return withTransaction(async (connection) => {
      const [result] = await connection.execute<ResultSetHeader>(
        "DELETE FROM sessions WHERE idle_expires_at <= UTC_TIMESTAMP(3) OR absolute_expires_at <= UTC_TIMESTAMP(3)",
      );
      return result.affectedRows;
    });
  }
}
