
import type {
  PoolConnection,
  RowDataPacket,
} from "mysql2/promise";

import { pool } from "./pool.js";

import {
  DATABASE_SESSION_TIMEZONE,
  DATABASE_SQL_MODES,
} from "./session-settings.js";

interface SessionRow extends RowDataPacket {
  ok: number;
  sessionTimezone: string;
  sessionSqlMode: string;
}

async function checkConnection(): Promise<void> {
  let connection: PoolConnection | undefined;

  let reusable = false;

  try {
    connection = await pool.getConnection();

    const [rows] = await connection.execute<SessionRow[]>(
      `SELECT
         1 AS ok,
         @@SESSION.time_zone AS sessionTimezone,
         @@SESSION.sql_mode AS sessionSqlMode`,
    );

    const session = rows[0];

    if (session?.ok !== 1) {
      throw new Error("Unexpected database response.");
    }

    if (
      session.sessionTimezone !==
      DATABASE_SESSION_TIMEZONE
    ) {
      throw new Error("Database timezone validation failed.");
    }

    const activeModes = new Set(
      session.sessionSqlMode.split(","),
    );

    if (
      !DATABASE_SQL_MODES.every(
        (mode) => activeModes.has(mode),
      )
    ) {
      throw new Error("Database SQL mode validation failed.");
    }

    reusable = true;

    console.log("Database connection successful.");

    console.log("MariaDB connection pool is working.");

    console.log("Database session timezone: PASSED");

    console.log("Database strict SQL mode: PASSED");
  } catch {
    console.error(
      "Database connection or session validation failed.",
    );

    process.exitCode = 1;
  } finally {
    if (connection) {
      if (reusable) {
        connection.release();
      } else {
        connection.destroy();
      }
    }

    await pool.end();
  }
}

void checkConnection();
