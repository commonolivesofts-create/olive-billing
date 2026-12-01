import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler } from "express";

import { logger } from "../config/logger.js";
import { ERROR_CODES } from "../constants/error-codes.js";
import { AppError } from "../utils/app-error.js";
import { sendError } from "../utils/api-response.js";

function getBodyParserError(error: unknown): {
  statusCode: number;
  message: string;
} | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const details = error as {
    type?: unknown;
    status?: unknown;
  };

  if (details.type === "entity.parse.failed" && details.status === 400) {
    return {
      statusCode: 400,
      message: "Invalid JSON request body.",
    };
  }

  if (details.type === "entity.too.large" && details.status === 413) {
    return {
      statusCode: 413,
      message: "Request body exceeds the allowed size.",
    };
  }

  if (
    (details.type === "encoding.unsupported" ||
      details.type === "charset.unsupported") &&
    details.status === 415
  ) {
    return {
      statusCode: 415,
      message: "Unsupported request encoding.",
    };
  }

  if (
    (details.type === "request.aborted" ||
      details.type === "request.size.invalid") &&
    details.status === 400
  ) {
    return {
      statusCode: 400,
      message: "Invalid or incomplete request body.",
    };
  }

  return null;
}

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const requestId =
    typeof res.locals.requestId === "string" && res.locals.requestId.length > 0
      ? res.locals.requestId
      : randomUUID();

  res.locals.requestId = requestId;

  res.setHeader("X-Request-Id", requestId);

  const bodyParserError = getBodyParserError(error);

  if (bodyParserError) {
    sendError(
      res,
      bodyParserError.statusCode,
      ERROR_CODES.BAD_REQUEST,
      bodyParserError.message,
      requestId,
    );

    return;
  }

  if (
    error instanceof AppError &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    sendError(
      res,
      error.statusCode,
      error.code,
      error.message,
      requestId,
      error.details,
    );

    return;
  }

  if (
    error instanceof AppError &&
    error.statusCode === 503 &&
    error.code === ERROR_CODES.SERVICE_UNAVAILABLE
  ) {
    sendError(
      res,
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "Application service is unavailable.",
      requestId,
    );

    return;
  }

  logger.error(
    {
      requestId,
      errorCode: ERROR_CODES.INTERNAL_ERROR,
    },
    "Unexpected application error.",
  );

  sendError(
    res,
    500,
    ERROR_CODES.INTERNAL_ERROR,
    "An unexpected error occurred.",
    requestId,
  );
};
