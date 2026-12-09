
import mysql from "mysql2/promise";

import type { PoolConnection } from "mysql2/promise";

import { getDatabaseConfig } from "../config/env.js";

import {
  initializeDatabaseSession,
} from "./session-settings.js";

const databaseConfig = getDatabaseConfig();

const internalPool = mysql.createPool({
  ...databaseConfig,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 50,
  connectTimeout: 10000,

  charset: "utf8mb4",
  timezone: "Z",
  dateStrings: true,

  decimalNumbers: false,
  supportBigNumbers: true,
  bigNumberStrings: true,

  multipleStatements: false,
});

async function getConnection(): Promise<PoolConnection> {
  const connection = await internalPool.getConnection();

  try {
    await initializeDatabaseSession(connection);

    return connection;
  } catch (error) {
    connection.destroy();

    throw error;
  }
}

async function end(): Promise<void> {
  await internalPool.end();
}

export const pool = {
  getConnection,
  end,
};
