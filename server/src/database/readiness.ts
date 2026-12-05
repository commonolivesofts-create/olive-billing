import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { pool } from "./pool.js";

const READINESS_TIMEOUT_MS = 3000;

const REQUIRED_MIGRATION_VERSION = "0001";

const REQUIRED_MIGRATION_FILENAME = "0001_schema_migrations.sql";

interface MigrationRow extends RowDataPacket {
  version: string;
  filename: string;
  checksum: string;
  status: string;
}

function getRequiredMigrationChecksum(): string {
  const migrationUrl = new URL(
    "../../migrations/" + REQUIRED_MIGRATION_FILENAME,
    import.meta.url,
  );

  const migrationSql = readFileSync(migrationUrl, "utf8").replace(
    /\r\n/g,
    "\n",
  );

  return createHash("sha256").update(migrationSql).digest("hex");
}

export async function checkDatabaseReadiness(): Promise<boolean> {
  const expectedChecksum = getRequiredMigrationChecksum();

  let connection: PoolConnection | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let expired = false;
  let reusable = false;

  const check = async (): Promise<boolean> => {
    try {
      const acquired = await pool.getConnection();

      if (expired) {
        acquired.release();
        return false;
      }

      connection = acquired;

      const [rows] = await connection.execute<MigrationRow[]>(
        `SELECT version, filename, checksum, status
         FROM schema_migrations
         WHERE version = ?`,
        [REQUIRED_MIGRATION_VERSION],
      );

      reusable = true;

      return (
        rows.length === 1 &&
        rows[0].version === REQUIRED_MIGRATION_VERSION &&
        rows[0].filename === REQUIRED_MIGRATION_FILENAME &&
        rows[0].checksum === expectedChecksum &&
        rows[0].status === "APPLIED"
      );
    } catch {
      return false;
    }
  };

  const deadline = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      resolve(false);
    }, READINESS_TIMEOUT_MS);
  });

  try {
    return await Promise.race([check(), deadline]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }

    if (connection !== undefined) {
      if (expired || !reusable) {
        connection.destroy();
      } else {
        connection.release();
      }
    }
  }
}
