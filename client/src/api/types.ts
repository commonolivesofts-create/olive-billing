export type ApiIdentifier = string;
export type ApiDecimal = string;

export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiPagination {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ApiMeta {
  pagination?: ApiPagination;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  requestId: string;
  meta?: ApiMeta;
}

export interface ApiFailure {
  success: false;
  message: string;
  data: null;
  error: {
    code: string;
    details: ApiErrorDetail[];
  };
  requestId: string;
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  requestId: string | null;
  etag: string | null;
  meta?: ApiMeta;
}

export type ApiQueryValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  method?: ApiMethod;
  query?: Record<string, ApiQueryValue>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  idempotencyKey?: string;
  ifMatch?: string;
}
