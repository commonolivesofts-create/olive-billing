import { describe, expect, it } from "vitest";

import {
  ApiError,
  getSafeErrorMessage,
  getSafeHttpMessage,
  isRetryableReadError,
  parseRetryAfter,
} from "../api/errors";

import {
  apiDecimalSchema,
  apiIdentifierSchema,
  apiPaginationSchema,
} from "../api/schemas";

import { clearCsrfToken, getCsrfToken, setCsrfToken } from "../api/csrf";

import {
  getQueryRetryDelay,
  queryClient,
  shouldRetryQuery,
} from "../config/queryClient";

describe("Financial data precision", () => {
  it.each(["0", "100.00", "-25.50", "9007199254740993.123456789"])(
    "preserves decimal string %s",
    (value) => {
      expect(apiDecimalSchema.parse(value)).toBe(value);
    },
  );

  it.each([100, "1e5", "", "NaN", "1,000", " 10 "])(
    "rejects invalid decimal %s",
    (value) => {
      expect(apiDecimalSchema.safeParse(value).success).toBe(false);
    },
  );

  it("preserves large identifiers", () => {
    const value = "900719925474099312345";

    expect(apiIdentifierSchema.parse(value)).toBe(value);
  });

  it.each([123, "", null])("rejects invalid identifier %s", (value) => {
    expect(apiIdentifierSchema.safeParse(value).success).toBe(false);
  });
});

describe("Pagination validation", () => {
  const pagination = {
    page: 1,
    limit: 25,
    totalRecords: 50,
    totalPages: 2,
    hasNextPage: true,
    hasPreviousPage: false,
  };

  it("accepts valid pagination", () => {
    expect(apiPaginationSchema.parse(pagination)).toEqual(pagination);
  });

  it.each([0, -1, 101, 1.5])("rejects invalid limit %s", (limit) => {
    expect(
      apiPaginationSchema.safeParse({ ...pagination, limit }).success,
    ).toBe(false);
  });

  it("rejects negative record totals", () => {
    expect(
      apiPaginationSchema.safeParse({
        ...pagination,
        totalRecords: -1,
      }).success,
    ).toBe(false);
  });
});

describe("Retry-After parsing", () => {
  const now = Date.UTC(2026, 0, 1);

  it.each([
    ["0", 0],
    ["10", 10000],
    [" 30 ", 30000],
  ])("parses seconds %s", (value, expected) => {
    expect(parseRetryAfter(value, now)).toBe(expected);
  });

  it("parses a valid HTTP date", () => {
    expect(parseRetryAfter(new Date(now + 10000).toUTCString(), now)).toBe(
      10000,
    );
  });

  it("returns zero for an expired HTTP date", () => {
    expect(parseRetryAfter(new Date(now - 10000).toUTCString(), now)).toBe(0);
  });

  it.each([
    null,
    "",
    "invalid",
    "-1",
    "1.5",
    "2026-01-01",
    "999999999999999999999",
    "Mon, 30 Feb 2026 00:00:00 GMT",
  ])("rejects invalid Retry-After %s", (value) => {
    expect(parseRetryAfter(value, now)).toBeNull();
  });
});

describe("Safe API errors", () => {
  it("uses approved messages for known error codes", () => {
    expect(getSafeHttpMessage(500, "INTERNAL_ERROR")).toBe(
      "An unexpected error occurred.",
    );
  });

  it("uses a safe fallback for unknown codes", () => {
    expect(getSafeHttpMessage(503, "UNKNOWN")).toBe(
      "The service is temporarily unavailable.",
    );
  });

  it("does not expose unexpected exception messages", () => {
    expect(getSafeErrorMessage(new Error("Internal diagnostic fixture"))).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("preserves the request identifier", () => {
    const error = new ApiError("Safe message", {
      kind: "http",
      method: "GET",
      status: 503,
      requestId: "fixture-request-001",
    });

    expect(error.requestId).toBe("fixture-request-001");
    expect(getSafeErrorMessage(error)).toBe("Safe message");
  });
});

describe("API retry policy", () => {
  it.each([500, 502, 503, 504])(
    "allows one retry for GET status %s",
    (status) => {
      const error = new ApiError("Service unavailable", {
        kind: "http",
        method: "GET",
        status,
      });

      expect(shouldRetryQuery(0, error)).toBe(true);
      expect(shouldRetryQuery(1, error)).toBe(false);
    },
  );

  it.each([400, 401, 403, 404, 409, 412, 422, 429])(
    "never retries HTTP status %s",
    (status) => {
      const error = new ApiError("Request failed", {
        kind: "http",
        method: "GET",
        status,
      });

      expect(shouldRetryQuery(0, error)).toBe(false);
    },
  );

  it.each([400, 401, 403, 404, 409, 412, 422, 429])(
    "does not retry a response timeout for status %s",
    (status) => {
      const error = new ApiError("Request timed out", {
        kind: "timeout",
        method: "GET",
        status,
      });

      expect(isRetryableReadError(error)).toBe(false);
    },
  );

  it.each(["POST", "PUT", "PATCH", "DELETE"] as const)(
    "does not retry mutation method %s",
    (method) => {
      const error = new ApiError("Network failure", {
        kind: "network",
        method,
      });

      expect(isRetryableReadError(error)).toBe(false);
    },
  );

  it.each(["network", "timeout"] as const)(
    "allows a transient GET %s retry",
    (kind) => {
      const error = new ApiError("Request failed", {
        kind,
        method: "GET",
      });

      expect(shouldRetryQuery(0, error)).toBe(true);
    },
  );

  it.each(["cancelled", "invalid-response", "configuration"] as const)(
    "does not retry %s errors",
    (kind) => {
      const error = new ApiError("Request failed", {
        kind,
        method: "GET",
      });

      expect(shouldRetryQuery(0, error)).toBe(false);
    },
  );

  it("respects Retry-After delays", () => {
    const error = new ApiError("Service unavailable", {
      kind: "http",
      method: "GET",
      status: 503,
      retryAfterMs: 5000,
    });

    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(getQueryRetryDelay(0, error)).toBe(5000);
  });

  it("does not retry excessive Retry-After delays", () => {
    const error = new ApiError("Service unavailable", {
      kind: "http",
      method: "GET",
      status: 503,
      retryAfterMs: 60000,
    });

    expect(shouldRetryQuery(0, error)).toBe(false);
  });

  it("disables automatic mutation retries", () => {
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false);
  });
});

describe("In-memory CSRF token management", () => {
  it("sets, reads and clears a token", () => {
    clearCsrfToken();

    try {
      expect(getCsrfToken()).toBeNull();

      setCsrfToken("csrf-fixture-value");

      expect(getCsrfToken()).toBe("csrf-fixture-value");
    } finally {
      clearCsrfToken();
    }

    expect(getCsrfToken()).toBeNull();
  });

  it("rejects blank tokens", () => {
    expect(() => setCsrfToken("   ")).toThrow("Invalid CSRF token.");
  });
});
