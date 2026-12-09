
import type { Connection } from "mysql2/promise";

export const DATABASE_SESSION_TIMEZONE = "+00:00";

export const DATABASE_SQL_MODES = [
  "STRICT_TRANS_TABLES",
  "NO_ZERO_IN_DATE",
  "NO_ZERO_DATE",
  "ERROR_FOR_DIVISION_BY_ZERO",
  "NO_ENGINE_SUBSTITUTION",
] as const;

export const DATABASE_SQL_MODE = DATABASE_SQL_MODES.join(",");

export async function initializeDatabaseSession(
  connection: Pick<Connection, "query">,
): Promise<void> {
  await connection.query(
    "SET SESSION time_zone = ?",
    [DATABASE_SESSION_TIMEZONE],
  );

  await connection.query(
    "SET SESSION sql_mode = ?",
    [DATABASE_SQL_MODE],
  );
}
