import type { Response } from "express";
import type { ErrorCode } from "../constants/error-codes.js";
import type {
  ApiSuccessResponse,
  ApiErrorResponse,
  ErrorDetail,
} from "../types/api-response.js";

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T,
  requestId: string,
): Response {
  const response: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
    requestId,
  };

  return res.status(statusCode).json(response);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: ErrorCode,
  message: string,
  requestId: string,
  details: ErrorDetail[] = [],
): Response {
  const response: ApiErrorResponse = {
    success: false,
    message,
    data: null,
    error: {
      code,
      details,
    },
    requestId,
  };

  return res.status(statusCode).json(response);
}
