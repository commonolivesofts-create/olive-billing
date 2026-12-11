import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../../database/pool.js";

/** MariaDB BIGINT UNSIGNED identifiers are always represented as decimal strings. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  isActive: boolean;
}

export interface PublicAuthUser {
  id: string;
  name: string;
  email: string;
}

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  is_active: number;
}

const USER_COLUMNS = "id, name, email, password_hash, is_active";
const MAX_UNSIGNED_BIGINT = 18446744073709551615n;

function isValidUserId(value: string): boolean {
  return /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= MAX_UNSIGNED_BIGINT;
}

function mapUser(row: UserRow): AuthUser {
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    isActive: row.is_active === 1,
  };
}

export function toPublicAuthUser(user: AuthUser): PublicAuthUser {
  return { id: user.id, name: user.name, email: user.email };
}

/** Returns active and inactive accounts; callers enforce authentication policy. */
export async function findAuthUserByEmail(email: string): Promise<AuthUser | null> {
  if (typeof email !== "string" || email.length === 0 || email.length > 254) {
    return null;
  }
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute<UserRow[]>(
      `SELECT ${USER_COLUMNS} FROM users WHERE email = ? LIMIT 1`,
      [email],
    );
    return rows.length === 0 ? null : mapUser(rows[0]);
  } finally {
    connection.release();
  }
}

/** Used to refresh the authenticated user's current status and public profile. */
export async function findAuthUserById(userId: string): Promise<AuthUser | null> {
  if (typeof userId !== "string" || !isValidUserId(userId)) {
    return null;
  }
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute<UserRow[]>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
      [userId],
    );
    return rows.length === 0 ? null : mapUser(rows[0]);
  } finally {
    connection.release();
  }
}

/** Call only after successful credential verification and account-status checks. */
export async function updateLastLoginAt(userId: string): Promise<void> {
  if (typeof userId !== "string" || !isValidUserId(userId)) {
    throw new Error("Invalid user identifier");
  }
  const connection = await pool.getConnection();
  try {
    await connection.execute(
      "UPDATE users SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ? AND is_active = 1",
      [userId],
    );
  } finally {
    connection.release();
  }
}
