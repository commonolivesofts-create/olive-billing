import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import mysql from "mysql2/promise";

import { hashNewPassword } from "../../src/modules/auth/password.service.js";

const DATABASE = "olive_billing_test";
const HOST = "127.0.0.1";
const PORT = 3307;
const ADMIN_USER = "root";

const TEST_EMAIL = "integration.test@olive-billing.invalid";
const TEST_NAME = "Olive Billing Integration Test";

const args = process.argv.slice(2);
const execute = args.length === 1 && args[0] === "--execute";

if (args.length > 1 || (args.length === 1 && !execute)) {
  console.error("Usage: create-test-user.mts [--execute]");
  process.exitCode = 1;
} else {
  await main();
}

async function readAdminPassword(): Promise<string> {
  if (process.stdin.isTTY) {
    throw new Error("Use the PowerShell secure-input launcher.");
  }

  const rl = createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  try {
    const iterator = rl[Symbol.asyncIterator]();
    const result = await iterator.next();

    if (result.done) {
      throw new Error(
        "Password input stream closed before a value was received.",
      );
    }

    // An empty string is valid for this local TEST database.
    return result.value;
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  console.log("Olive Billing TEST User Provisioning");
  console.log("----------------------------------");
  console.log(`Database: ${DATABASE}`);
  console.log(`Host: ${HOST}:${PORT}`);
  console.log(`Account: ${TEST_EMAIL}`);
  console.log(`Mode: ${execute ? "EXECUTE" : "READ-ONLY PREFLIGHT"}`);

  const adminPassword = await readAdminPassword();

  const connection = await mysql.createConnection({
    host: HOST,
    port: PORT,
    user: ADMIN_USER,
    password: adminPassword,
    database: DATABASE,
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: false,
    connectTimeout: 10000,
  });

  try {
    const [dbRows] = await connection.query<
      Array<mysql.RowDataPacket & { database_name: string }>
    >("SELECT DATABASE() AS database_name");

    if (dbRows[0]?.database_name !== DATABASE) {
      throw new Error("Connected database is not the approved TEST database.");
    }

    const [existingRows] = await connection.execute<
      Array<mysql.RowDataPacket & { id: string }>
    >("SELECT id FROM users WHERE email = ? LIMIT 1", [TEST_EMAIL]);

    if (existingRows.length > 0) {
      console.log("TEST user already exists. No changes performed.");
      return;
    }

    if (!execute) {
      console.log("Preflight passed.");
      console.log("TEST user does not exist.");
      console.log("No database changes performed.");
      return;
    }

    const generatedPassword = randomBytes(36).toString("base64url");
    const passwordHash = await hashNewPassword(generatedPassword);

    await connection.beginTransaction();

    try {
      const [result] = await connection.execute<mysql.ResultSetHeader>(
        `INSERT INTO users
       (name, email, password_hash, is_active)
     VALUES (?, ?, ?, 1)`,
        [TEST_NAME, TEST_EMAIL, passwordHash],
      );

      if (result.affectedRows !== 1) {
        throw new Error("Expected exactly one inserted user.");
      }

      const [verifiedRows] = await connection.execute<
        Array<
          mysql.RowDataPacket & {
            id: string;
            email: string;
            is_active: number;
          }
        >
      >(
        `SELECT id, email, is_active
     FROM users
     WHERE email = ?
     LIMIT 1`,
        [TEST_EMAIL],
      );

      if (
        verifiedRows.length !== 1 ||
        verifiedRows[0].email !== TEST_EMAIL ||
        verifiedRows[0].is_active !== 1
      ) {
        throw new Error("Inserted TEST user verification failed.");
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }

    console.log("");
    console.log("TEST user created and verified.");
    console.log(`Email: ${TEST_EMAIL}`);
    console.log("");
    console.log("TEMPORARY TEST PASSWORD:");
    console.log(generatedPassword);
    console.log("");
    console.log("Keep this password locally. Do not share it.");
  } finally {
    await connection.end();
  }
}
