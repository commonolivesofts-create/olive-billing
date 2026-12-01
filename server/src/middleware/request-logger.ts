import type { RequestHandler } from "express";

import { logger } from "../config/logger.js";

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  const requestId = res.locals.requestId;

  let logged = false;

  function logRequest(aborted: boolean): void {
    if (logged) {
      return;
    }

    logged = true;

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

    const statusCode = aborted && !res.headersSent ? null : res.statusCode;

    const logData = {
      requestId,
      method: req.method,
      statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      aborted,
    };

    if (aborted) {
      logger.warn(logData, "HTTP request aborted");
      return;
    }

    if (res.statusCode >= 500) {
      logger.error(logData, "HTTP request failed");
      return;
    }

    if (res.statusCode >= 400) {
      logger.warn(logData, "HTTP request rejected");
      return;
    }

    logger.info(logData, "HTTP request completed");
  }

  res.once("finish", () => {
    logRequest(false);
  });

  res.once("close", () => {
    if (!res.writableFinished) {
      logRequest(true);
    }
  });

  next();
};
