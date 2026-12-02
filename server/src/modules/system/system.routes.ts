import { Router } from "express";

import { ERROR_CODES } from "../../constants/error-codes.js";

import { sendSuccess, sendError } from "../../utils/api-response.js";

import { checkDatabaseReadiness } from "../../database/readiness.js";

const systemRouter = Router();

systemRouter.get("/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");

  return sendSuccess(
    res,
    200,
    "Application is healthy",
    {
      status: "healthy",
    },
    res.locals.requestId,
  );
});

systemRouter.get("/ready", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const ready = await checkDatabaseReadiness();

  if (!ready) {
    return sendError(
      res,
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "Application is not ready",
      res.locals.requestId,
    );
  }

  return sendSuccess(
    res,
    200,
    "Application is ready",
    {
      status: "ready",
    },
    res.locals.requestId,
  );
});

export default systemRouter;
