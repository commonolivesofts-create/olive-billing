import type { ApiErrorDetail, ApiMethod } from "./types";

export type ApiErrorKind =
  | "http"
  | "network"
  | "timeout"
  | "cancelled"
  | "invalid-response"
  | "configuration";

interface ApiErrorOptions {
  kind: ApiErrorKind;
  method: ApiMethod;
  status?: number;
  code?: string;
  requestId?: string | null;
  retryAfterMs?: number | null;
  details?: ApiErrorDetail[];
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly method: ApiMethod;
  readonly status: number | null;
  readonly code: string;
  readonly requestId: string | null;
  readonly retryAfterMs: number | null;
  readonly details: readonly ApiErrorDetail[];

  constructor(message: string, options: ApiErrorOptions) {
    super(message);

    this.name = "ApiError";
    this.kind = options.kind;
    this.method = options.method;
    this.status = options.status ?? null;
    this.code = options.code ?? "UNKNOWN_ERROR";
    this.requestId = options.requestId ?? null;
    this.retryAfterMs = options.retryAfterMs ?? null;
    this.details = options.details ?? [];
  }
}

const safeMessages: Record<string, string> = {
  BAD_REQUEST: "The request could not be processed.",
  INVALID_CREDENTIALS: "Invalid login credentials.",
  UNAUTHENTICATED: "Authentication is required.",
  SESSION_EXPIRED: "Your session has expired.",
  FORBIDDEN: "You do not have permission for this action.",
  CSRF_INVALID: "Security validation failed. Please try again.",
  NOT_FOUND: "The requested record was not found.",
  DUPLICATE_RECORD: "This record already exists.",
  INVALID_STATUS: "This action is not allowed in the current status.",
  INVOICE_ALREADY_ISSUED: "The invoice has already been issued.",
  BILLING_CYCLE_EXISTS: "The billing cycle already exists.",
  VERSION_CONFLICT: "The record has changed. Please refresh it.",
  VALIDATION_ERROR: "Please review the submitted information.",
  PAYMENT_EXCEEDS_BALANCE: "Payment exceeds the outstanding balance.",
  TAX_CONFIGURATION_REQUIRED: "Tax configuration is required.",
  PDF_GENERATION_FAILED: "Unable to generate the PDF.",
  EMAIL_SEND_FAILED: "Unable to send the email.",
  RATE_LIMIT_EXCEEDED: "Too many requests. Please try again later.",
  INTERNAL_ERROR: "An unexpected error occurred.",
  SERVICE_UNAVAILABLE: "The service is temporarily unavailable.",
};

export function getSafeHttpMessage(status: number, code: string): string {
  if (Object.hasOwn(safeMessages, code)) {
    return safeMessages[code];
  }

  switch (status) {
    case 400:
      return "The request could not be processed.";
    case 401:
      return "Authentication is required.";
    case 403:
      return "You do not have permission for this action.";
    case 404:
      return "The requested resource was not found.";
    case 409:
      return "The request conflicts with the current record.";
    case 412:
      return "The record has changed. Please refresh it.";
    case 422:
      return "Please review the submitted information.";
    case 429:
      return "Too many requests. Please try again later.";
    default:
      return status >= 500
        ? "The service is temporarily unavailable."
        : "Unable to complete the request.";
  }
}

export function getSafeErrorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Something went wrong. Please try again.";
}

export function parseRetryAfter(
  value: string | null,
  now = Date.now(),
): number | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim();

  if (/^\d+$/.test(normalized)) {
    const milliseconds = Number(normalized) * 1000;

    return Number.isSafeInteger(milliseconds) ? milliseconds : null;
  }

  if (
    !/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(
      normalized,
    )
  ) {
    return null;
  }

  const timestamp = Date.parse(normalized);

  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toUTCString() !== normalized
  ) {
    return null;
  }

  return Number.isFinite(timestamp) ? Math.max(0, timestamp - now) : null;
}

export function isRetryableReadError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.method !== "GET") {
    return false;
  }

  if (
    [
      "UNAUTHENTICATED",
      "SESSION_EXPIRED",
      "INVALID_CREDENTIALS",
      "FORBIDDEN",
      "CSRF_INVALID",
      "VALIDATION_ERROR",
      "RATE_LIMIT_EXCEEDED",
    ].includes(error.code)
  ) {
    return false;
  }

  if (error.kind === "network" || error.kind === "timeout") {
    return error.status === null || [200, 502, 503, 504].includes(error.status);
  }

  return (
    error.kind === "http" &&
    error.status !== null &&
    [502, 503, 504].includes(error.status)
  );
}

export interface SafeFieldError<TField extends string> {
  field: TField;
  message: string;
}

export function getSafeValidationFieldErrors<TField extends string>(
  error: unknown,
  approvedFields: Readonly<Record<TField, string>>,
): SafeFieldError<TField>[] {
  if (
    !(error instanceof ApiError) ||
    error.kind !== "http" ||
    error.status !== 422 ||
    error.code !== "VALIDATION_ERROR"
  ) {
    return [];
  }

  const fieldErrors: SafeFieldError<TField>[] = [];
  const mappedFields = new Set<string>();

  for (const detail of error.details) {
    const field = detail.field;

    if (
      field === "__proto__" ||
      field === "constructor" ||
      field === "prototype" ||
      !Object.hasOwn(approvedFields, field) ||
      mappedFields.has(field)
    ) {
      continue;
    }

    const approvedField = field as TField;
    const message = approvedFields[approvedField];

    if (typeof message !== "string" || !message.trim()) {
      continue;
    }

    fieldErrors.push({
      field: approvedField,
      message,
    });

    mappedFields.add(field);
  }

  return fieldErrors;
}
