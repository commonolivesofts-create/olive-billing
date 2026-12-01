import type { PoolConnection } from "mysql2/promise";

import { pool } from "./pool.js";
import { logger } from "../config/logger.js";

type TransactionCallback<T> = (
  connection: PoolConnection,
) => Promise<T>;

export async function withTransaction<T>(
  callback: TransactionCallback<T>,
): Promise<T> {
  const connection = await pool.getConnection();

  let phase: "begin" | "work" | "commit" = "begin";
  let reusable = false;

  try {
    await connection.beginTransaction();

    phase = "work";

    const result = await callback(connection);

    phase = "commit";

    await connection.commit();

    reusable = true;

    return result;
  } catch (error) {
    if (phase !== "begin") {
      try {
        await connection.rollback();

        reusable = phase === "work";
      } catch {
        logger.error(
          "Database transaction rollback failed.",
        );
      }
    }

    if (phase === "commit") {
      logger.error(
        "Database transaction commit failed. Transaction outcome may be uncertain.",
      );
    }

    throw error;
  } finally {
    if (reusable) {
      connection.release();
    } else {
      connection.destroy();
    }
  }
}