import { pool } from "./pool.js";
import type { RowDataPacket } from "mysql2";

async function checkConnection(): Promise<void> {
  try {
    const [rows] = await pool.execute<RowDataPacket[]>("SELECT 1 AS ok");

    if (rows[0]?.ok !== 1) {
      throw new Error("Unexpected database response.");
    }

    console.log("Database connection successful.");
    console.log("MariaDB connection pool is working.");
  } catch {
    console.error("Database connection failed.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void checkConnection();
