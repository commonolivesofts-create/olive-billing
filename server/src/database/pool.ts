import mysql from "mysql2/promise";
import { getDatabaseConfig } from "../config/env.js";

const databaseConfig = getDatabaseConfig();

export const pool = mysql.createPool({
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
