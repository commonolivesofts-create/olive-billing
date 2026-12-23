import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { pool } from "./pool.js";

const READINESS_TIMEOUT_MS = 3000;

const required = [
  "0001_schema_migrations.sql",
  "0002_create_authentication_tables.sql",
  "0003_create_settings_tables.sql",
  "0004_create_master_tables.sql",
  "0005_create_invoice_tables.sql",
  "0006_create_recurring_billing_tables.sql",
  "0007_create_settlement_tables.sql",
];

interface MigrationRow extends RowDataPacket {
  version: string;
  filename: string;
  checksum: string;
  status: string;
}

export async function checkDatabaseReadiness(readMigration: (url: URL) => string = url => readFileSync(url, "utf8")): Promise<boolean> {
  let expected: { version: string; filename: string; checksum: string }[];
  try {
    expected = required.map(filename => {
      const sql = readMigration(new URL("../../migrations/" + filename, import.meta.url)).replace(/\r\n/g, "\n");
      if (!sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(?:--|#).*$/gm, "").trim()) throw new Error("Empty migration");
      return { version: filename.slice(0, 4), filename, checksum: createHash("sha256").update(sql).digest("hex") };
    });
  } catch {
    return false;
  }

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
         WHERE version IN (${expected.map(() => "?").join(", ")})`,
        expected.map(item => item.version),
      );

      reusable = true;
      return rows.length === expected.length && expected.every(item => rows.some(row =>
        row.version === item.version && row.filename === item.filename &&
        row.checksum === item.checksum && row.status === "APPLIED"));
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
