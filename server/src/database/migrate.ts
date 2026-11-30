import mysql from "mysql2/promise";
import type { RowDataPacket } from "mysql2";
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { getDatabaseConfig, getEnvironment } from "../config/env.js";

interface MigrationRecord extends RowDataPacket {
  version: string;
  filename: string;
  checksum: string;
  status: "PENDING" | "APPLIED";
}

async function migrate(): Promise<void> {
  if (getEnvironment() !== "development") {
    throw new Error(
      "This migration command is restricted to local development.",
    );
  }

  const databaseConfig = getDatabaseConfig();

  if (databaseConfig.host !== "127.0.0.1") {
    throw new Error("Migration database must be local.");
  }

  const database = databaseConfig.database;

  const migrationDirectory = new URL("../../migrations/", import.meta.url);

  const filenames = (await readdir(migrationDirectory))
    .filter((filename) => filename.endsWith(".sql"))
    .sort();

  const migrations = await Promise.all(
    filenames.map(async (filename) => {
      if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(filename)) {
        throw new Error("Invalid migration filename.");
      }

      const sql = (
        await readFile(new URL(filename, migrationDirectory), "utf8")
      ).replace(/\r\n/g, "\n");

      return {
        version: filename.substring(0, 4),
        filename,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );

  if (migrations[0]?.filename !== "0001_schema_migrations.sql") {
    throw new Error("Initial migration file is missing.");
  }

  if (
    new Set(migrations.map((item) => item.version)).size !== migrations.length
  ) {
    throw new Error("Duplicate migration versions detected.");
  }

  const connection = await mysql.createConnection({
    ...databaseConfig,

    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 10000,
    multipleStatements: true,
  });

  const lockName = createHash("sha256")
    .update(`olive-billing-migrations:${database}`)
    .digest("hex");

  let lockAcquired = false;

  try {
    await connection.query("SET time_zone = '+00:00'");

    await connection.query(
      "SET SESSION sql_mode = " +
        "'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE," +
        "NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO," +
        "NO_ENGINE_SUBSTITUTION'",
    );

    const [lockRows] = await connection.execute<RowDataPacket[]>(
      "SELECT GET_LOCK(?, 10) AS acquired",
      [lockName],
    );

    if (Number(lockRows[0]?.acquired) !== 1) {
      throw new Error("Unable to acquire migration lock.");
    }

    lockAcquired = true;

    const [tables] = await connection.execute<RowDataPacket[]>(
      `SELECT TABLE_NAME
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'schema_migrations'`,
    );

    if (tables.length === 0) {
      await connection.query(migrations[0].sql);
    }

    const [records] = await connection.execute<MigrationRecord[]>(
      `SELECT version, filename, checksum, status
       FROM schema_migrations
       ORDER BY version`,
    );

    for (const record of records) {
      const migration = migrations.find(
        (item) => item.version === record.version,
      );

      if (
        !migration ||
        migration.filename !== record.filename ||
        migration.checksum !== record.checksum
      ) {
        throw new Error(`Migration integrity check failed: ${record.version}`);
      }

      if (record.status !== "APPLIED") {
        throw new Error(`Unresolved migration detected: ${record.version}`);
      }
    }

    for (const migration of migrations) {
      const existing = records.find(
        (record) => record.version === migration.version,
      );

      if (existing) {
        console.log(`Already applied: ${migration.filename}`);
        continue;
      }

      console.log(`Applying: ${migration.filename}`);

      await connection.execute(
        `INSERT INTO schema_migrations
         (version, filename, checksum, status)
         VALUES (?, ?, ?, 'PENDING')`,
        [migration.version, migration.filename, migration.checksum],
      );

      try {
        if (migration.version !== "0001") {
          await connection.query(migration.sql);
        }

        await connection.execute(
          `UPDATE schema_migrations
           SET status = 'APPLIED',
               applied_at = UTC_TIMESTAMP(3)
           WHERE version = ?`,
          [migration.version],
        );

        console.log(`Applied: ${migration.filename}`);
      } catch {
        console.error(`Migration failed: ${migration.filename}`);

        throw new Error("Manual migration recovery is required.");
      }
    }

    console.log("Database migrations completed successfully.");
  } finally {
    try {
      if (lockAcquired) {
        await connection.execute("SELECT RELEASE_LOCK(?)", [lockName]);
      }
    } finally {
      await connection.end();
    }
  }
}

migrate().catch((error: unknown) => {
  console.error("Migration process failed.");

  if (error && typeof error === "object") {
    const details = error as {
      code?: string;
      errno?: number;
      sqlState?: string;
    };

    console.error("Error code:", details.code ?? "UNKNOWN");

    console.error("Error number:", details.errno ?? "N/A");

    console.error("SQL state:", details.sqlState ?? "N/A");
  }

  process.exitCode = 1;
});
