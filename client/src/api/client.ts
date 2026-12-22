import { z } from "zod";

import { env } from "../config/env";
import { getCsrfToken } from "./csrf";

import { ApiError, getSafeHttpMessage, parseRetryAfter } from "./errors";

import { apiFailureSchema, apiSuccessSchema } from "./schemas";

import type { ApiMethod, ApiRequestOptions, ApiResponse } from "./types";
import { getSessionGeneration, notifySessionFailure } from "./sessionEvents";

const DEFAULT_TIMEOUT_MS = 30_000;

function createUrl(
  path: string,
  options: ApiRequestOptions,
  method: ApiMethod,
): string {
  const segments = path.slice(1).split("/");

  if (
    !path.startsWith("/") ||
    !segments.every(
      (segment) =>
        /^[A-Za-z0-9_-][A-Za-z0-9._~-]*$/.test(segment) &&
        segment !== "." &&
        segment !== "..",
    )
  ) {
    throw new ApiError("Invalid API endpoint.", {
      kind: "configuration",
      method,
      code: "INVALID_ENDPOINT",
    });
  }

  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null) {
      query.set(key, String(value));
    }
  }

  const queryString = query.toString();

  return `${env.apiBaseUrl}${path}` + (queryString ? `?${queryString}` : "");
}

function normalizeRequestId(value: string | null | undefined): string | null {
  if (!value || value.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(value)) {
    return null;
  }

  return value;
}

export async function apiRequest<T>(
  path: string,
  dataSchema: z.ZodType<T>,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const method = options.method ?? "GET";
  const requestGeneration = getSessionGeneration();

  const assertCurrentGeneration = () => {
    if (requestGeneration !== getSessionGeneration()) {
      throw new ApiError("Request cancelled.", {
        kind: "cancelled",
        method,
        code: "REQUEST_CANCELLED",
      });
    }
  };

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs <= 0 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new ApiError("Invalid request timeout.", {
      kind: "configuration",
      method,
      code: "INVALID_TIMEOUT",
    });
  }

  const url = createUrl(path, options, method);

  const headers = new Headers({
    Accept: "application/json",
  });

  let body: BodyInit | undefined;

  try {
    if (options.body !== undefined) {
      if (method === "GET") {
        throw new Error("GET cannot contain a body.");
      }

      if (typeof FormData !== "undefined" && options.body instanceof FormData) {
        body = options.body;
      } else {
        body = JSON.stringify(options.body);

        if (body === undefined) {
          throw new Error("Invalid JSON body.");
        }

        headers.set("Content-Type", "application/json");
      }
    }

    if (method !== "GET") {
      const csrfToken = getCsrfToken();

      if (csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
      }
    }

    if (options.idempotencyKey) {
      headers.set("Idempotency-Key", options.idempotencyKey);
    }

    if (options.ifMatch) {
      headers.set("If-Match", options.ifMatch);
    }
  } catch {
    throw new ApiError("Invalid request configuration.", {
      kind: "configuration",
      method,
      code: "INVALID_REQUEST",
    });
  }

  const controller = new AbortController();

  let abortKind: "cancelled" | "timeout" | null = null;

  let requestId: string | null = null;

  let status: number | undefined;

  let retryAfterMs: number | null = null;

  const cancelRequest = () => {
    if (!controller.signal.aborted) {
      abortKind = "cancelled";
      controller.abort();
    }
  };

  options.signal?.addEventListener("abort", cancelRequest, { once: true });

  if (options.signal?.aborted) {
    cancelRequest();
  }

  const timeout = setTimeout(() => {
    if (!controller.signal.aborted) {
      abortKind = "timeout";
      controller.abort();
    }
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });

    status = response.status;

    requestId = normalizeRequestId(response.headers.get("X-Request-Id"));

    const etag = response.headers.get("ETag");

    retryAfterMs = parseRetryAfter(response.headers.get("Retry-After"));

    if (status === 204) {
      const parsed = dataSchema.safeParse(undefined);

      if (!parsed.success) {
        throw new ApiError(
          "The server returned an unexpected empty response.",
          {
            kind: "invalid-response",
            method,
            status,
            requestId,
            code: "INVALID_RESPONSE",
          },
        );
      }

      assertCurrentGeneration();

      return {
        data: parsed.data,
        status,
        requestId,
        etag,
      };
    }

    let payload: unknown;

    try {
      const contentType = response.headers.get("Content-Type") ?? "";

      if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
        throw new Error("Unexpected content type.");
      }

      payload = await response.json();
    } catch {
      if (controller.signal.aborted) {
        throw new Error("Request aborted.");
      }

      throw new ApiError(
        response.ok
          ? "The server returned an invalid response."
          : getSafeHttpMessage(status, ""),
        {
          kind: "invalid-response",
          method,
          status,
          requestId,
          retryAfterMs,
          code: "INVALID_RESPONSE",
        },
      );
    }

    if (
      typeof payload === "object" &&
      payload !== null &&
      "requestId" in payload &&
      typeof payload.requestId === "string"
    ) {
      const bodyRequestId = normalizeRequestId(payload.requestId);

      if (requestId && bodyRequestId && requestId !== bodyRequestId) {
        requestId = null;
      } else {
        requestId = requestId ?? bodyRequestId;
      }
    }

    if (!response.ok) {
      const parsed = apiFailureSchema.safeParse(payload);

      if (!parsed.success) {
        throw new ApiError(getSafeHttpMessage(status, ""), {
          kind: "invalid-response",
          method,
          status,
          requestId,
          retryAfterMs,
          code: "INVALID_RESPONSE",
        });
      }

      const failure = parsed.data;

      throw new ApiError(getSafeHttpMessage(status, failure.error.code), {
        kind: "http",
        method,
        status,
        code: failure.error.code,
        requestId,
        retryAfterMs,
        details: failure.error.details,
      });
    }

    const parsed = apiSuccessSchema(dataSchema).safeParse(payload);

    if (!parsed.success) {
      throw new ApiError("The server returned an invalid response.", {
        kind: "invalid-response",
        method,
        status,
        requestId,
        code: "INVALID_RESPONSE",
      });
    }

    assertCurrentGeneration();

    return {
      data: parsed.data.data,
      status,
      requestId,
      etag,
      meta: parsed.data.meta,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (
        error.kind !== "cancelled" &&
        requestGeneration !== getSessionGeneration()
      ) {
        throw new ApiError("Request cancelled.", {
          kind: "cancelled",
          method,
          status,
          requestId,
          code: "REQUEST_CANCELLED",
        });
      }

      if (!controller.signal.aborted) {
        notifySessionFailure(path, error, requestGeneration);
      }

      throw error;
    }

    if (abortKind === "cancelled") {
      throw new ApiError("Request cancelled.", {
        kind: "cancelled",
        method,
        status,
        requestId,
        code: "REQUEST_CANCELLED",
      });
    }

    if (abortKind === "timeout") {
      throw new ApiError("The request timed out.", {
        kind: "timeout",
        method,
        status,
        requestId,
        code: "REQUEST_TIMEOUT",
        retryAfterMs,
      });
    }

    throw new ApiError("Unable to connect to the service.", {
      kind: "network",
      method,
      status,
      requestId,
      code: "NETWORK_ERROR",
      retryAfterMs,
    });
  } finally {
    clearTimeout(timeout);

    options.signal?.removeEventListener("abort", cancelRequest);
  }
}

export function apiGet<T>(
  path: string,
  schema: z.ZodType<T>,
  options: Omit<ApiRequestOptions, "method" | "body"> = {},
): Promise<ApiResponse<T>> {
  return apiRequest(path, schema, {
    ...options,
    method: "GET",
  });
}

export function apiRequestNoContent(
  path: string,
  options: ApiRequestOptions,
): Promise<ApiResponse<undefined>> {
  return apiRequest(path, z.undefined(), options);
}
