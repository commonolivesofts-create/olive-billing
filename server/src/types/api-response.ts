import type { ErrorCode } from "../constants/error-codes.js";

export interface ErrorDetail {
  field: string;
  message: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  requestId: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  data: null;
  error: {
    code: ErrorCode;
    details: ErrorDetail[];
  };
  requestId: string;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
