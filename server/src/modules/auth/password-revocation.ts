import type { RowDataPacket } from "mysql2/promise";
import { withTransaction } from "../../database/transaction.js";
import { insertAuthAudit } from "../audit/audit.repository.js";
import type { MariaDbSessionStore } from "./session-store.js";

interface UserRow extends RowDataPacket { password_hash: string; is_active: number }
/** Hashes must come from the trusted password verification/hashing service, never HTTP input. */
export async function replaceVerifiedPassword(store: MariaDbSessionStore, userId: string,
  verifiedHash: string, replacementHash: string, requestId?: string): Promise<void> {
  if (!/^[1-9][0-9]{0,19}$/.test(userId) || BigInt(userId) > 18446744073709551615n ||
      !verifiedHash || !replacementHash || replacementHash === verifiedHash || replacementHash.length > 255) {
    throw new Error("Invalid password replacement");
  }
  await withTransaction(async connection => {
    const [rows] = await connection.execute<UserRow[]>(
      "SELECT password_hash, is_active FROM users WHERE id = ? FOR UPDATE", [userId]);
    if (rows.length !== 1 || rows[0].is_active !== 1 || rows[0].password_hash !== verifiedHash) {
      throw new Error("Authentication changed");
    }
    await connection.execute("UPDATE users SET password_hash = ? WHERE id = ?", [replacementHash, userId]);
    await store.revokeUserSessions(connection, userId);
    await insertAuthAudit(connection, {action: "PASSWORD_CHANGED", actorUserId: userId, requestId});
  });
}
