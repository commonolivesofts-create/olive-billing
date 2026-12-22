import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { apiGet, apiRequest, apiRequestNoContent } from "../api/client";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";
import { advanceSessionGeneration } from "../api/sessionEvents";

const schema = z.object({
  status: z.literal("healthy"),
});

function successResponse() {
  return Response.json({
    success: true,
    message: "OK",
    data: { status: "healthy" },
    requestId: "fixture-request-001",
  });
}

afterEach(() => {
  clearCsrfToken();
  vi.useRealTimers();
});

describe("Centralized API client", () => {
  it("validates a successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(successResponse()));

    const result = await apiGet("/health", schema);

    expect(result.data).toEqual({ status: "healthy" });
    expect(result.status).toBe(200);
    expect(result.requestId).toBe("fixture-request-001");
  });

  it("uses relative endpoints and encodes query parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(successResponse());

    vi.stubGlobal("fetch", fetchMock);

    await apiGet("/health", schema, {
      query: {
        search: "A & B",
        page: 1,
        active: false,
        omitted: null,
        missing: undefined,
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/health?search=A+%26+B&page=1&active=false",
      expect.objectContaining({
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      }),
    );
  });

  it.each([
    "https://example.com/health",
    "/../health",
    "//health",
    "/health?invalid=true",
    "/%2e%2e/health",
  ])("rejects unsafe endpoint %s", async (path) => {
    const fetchMock = vi.fn();

    vi.stubGlobal("fetch", fetchMock);

    await expect(apiGet(path, schema)).rejects.toMatchObject({
      kind: "configuration",
      code: "INVALID_ENDPOINT",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([0, -1, Infinity, 1.5])(
    "rejects invalid timeout %s",
    async (timeoutMs) => {
      await expect(
        apiGet("/health", schema, { timeoutMs }),
      ).rejects.toMatchObject({
        kind: "configuration",
        code: "INVALID_TIMEOUT",
      });
    },
  );

  it("rejects a GET request body", async () => {
    await expect(
      apiRequest("/health", schema, {
        method: "GET",
        body: { value: 1 },
      }),
    ).rejects.toMatchObject({
      kind: "configuration",
      code: "INVALID_REQUEST",
    });
  });

  it("preserves mutation headers and decimal strings", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 204,
        headers: {
          "X-Request-Id": "fixture-204",
          ETag: '"version-2"',
        },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);

    setCsrfToken("csrf-fixture-value");

    const result = await apiRequestNoContent("/fixture", {
      method: "POST",
      body: {
        amount: "9007199254740993.123456",
        id: "900719925474099312345",
      },
      idempotencyKey: "fixture-idempotency",
      ifMatch: '"version-1"',
    });

    const [url, options] = fetchMock.mock.calls[0];
    const headers = new Headers(options.headers);

    expect(url).toBe("/api/v1/fixture");
    expect(options.credentials).toBe("same-origin");
    expect(headers.get("X-CSRF-Token")).toBe("csrf-fixture-value");
    expect(headers.get("Idempotency-Key")).toBe("fixture-idempotency");
    expect(headers.get("If-Match")).toBe('"version-1"');
    expect(headers.get("Content-Type")).toBe("application/json");

    expect(JSON.parse(options.body)).toEqual({
      amount: "9007199254740993.123456",
      id: "900719925474099312345",
    });

    expect(result.status).toBe(204);
    expect(result.data).toBeUndefined();
    expect(result.requestId).toBe("fixture-204");
    expect(result.etag).toBe('"version-2"');
  });

  it("does not send CSRF headers with GET requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(successResponse());

    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken("csrf-fixture-value");

    await apiGet("/health", schema);

    const headers = new Headers(fetchMock.mock.calls[0][1].headers);

    expect(headers.has("X-CSRF-Token")).toBe(false);
  });

  it("sends FormData without a manual Content-Type header and preserves CSRF", async () => {
    const fetchMock = vi.fn().mockResolvedValue(successResponse());

    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken("csrf-fixture-value");

    const formData = new FormData();
    formData.append(
      "file",
      new File([new Uint8Array([1, 2, 3, 4])], "sample.png", {
        type: "image/png",
      }),
    );

    const result = await apiRequest("/settings/company/logo", schema, {
      method: "POST",
      body: formData,
    });

    const [url, options] = fetchMock.mock.calls[0];
    const headers = new Headers(options.headers);

    expect(url).toBe("/api/v1/settings/company/logo");
    expect(options.method).toBe("POST");
    expect(options.body).toBe(formData);
    expect(options.credentials).toBe("same-origin");
    expect(options.cache).toBe("no-store");
    expect(options.redirect).toBe("error");
    expect(headers.get("Accept")).toBe("application/json");
    expect(headers.get("X-CSRF-Token")).toBe("csrf-fixture-value");
    expect(headers.has("Content-Type")).toBe(false);
    expect(result.data).toEqual({ status: "healthy" });
  });

  it("rejects a FormData body on GET requests", async () => {
    const formData = new FormData();

    await expect(
      apiRequest("/health", schema, {
        method: "GET",
        body: formData,
      }),
    ).rejects.toMatchObject({
      kind: "configuration",
      code: "INVALID_REQUEST",
    });
  });

  it("rejects an unexpected empty response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "invalid-response",
      status: 204,
    });
  });

  it("rejects non-JSON responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>Invalid response</html>", {
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("rejects malformed JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{invalid", {
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("rejects an incorrect response schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          success: true,
          message: "OK",
          data: { status: "unexpected" },
          requestId: "fixture-request-002",
        }),
      ),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("returns safe HTTP errors and retry metadata", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            success: false,
            message: "Internal diagnostic fixture",
            data: null,
            error: {
              code: "SERVICE_UNAVAILABLE",
              details: [],
            },
            requestId: "fixture-error-001",
          },
          {
            status: 503,
            headers: { "Retry-After": "10" },
          },
        ),
      ),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "http",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "The service is temporarily unavailable.",
      requestId: "fixture-error-001",
      retryAfterMs: 10000,
    });
  });

  it("handles network failures safely", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Network fixture")),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "network",
      message: "Unable to connect to the service.",
    });
  });

  it("handles request cancellation", async () => {
    const controller = new AbortController();

    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, options: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          options.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
      }),
    );

    const request = apiGet("/health", schema, {
      signal: controller.signal,
    });

    controller.abort();

    await expect(request).rejects.toMatchObject({
      kind: "cancelled",
      code: "REQUEST_CANCELLED",
    });
  });

  it("handles request timeouts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, options: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          options.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
      }),
    );

    await expect(
      apiGet("/health", schema, { timeoutMs: 20 }),
    ).rejects.toMatchObject({
      kind: "timeout",
      code: "REQUEST_TIMEOUT",
    });
  });
  it("rejects a successful response from an earlier session generation", async () => {
    let resolveResponse!: (response: Response) => void;

    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });

    vi.stubGlobal("fetch", vi.fn().mockReturnValue(pendingResponse));

    const request = apiGet("/customers", schema);

    advanceSessionGeneration();

    resolveResponse(successResponse());

    await expect(request).rejects.toMatchObject({
      kind: "cancelled",
      code: "REQUEST_CANCELLED",
    });
  });

  it("rejects an HTTP error from an earlier session generation as cancelled", async () => {
    let resolveResponse!: (response: Response) => void;

    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });

    vi.stubGlobal("fetch", vi.fn().mockReturnValue(pendingResponse));

    const request = apiGet("/customers", schema);

    advanceSessionGeneration();

    resolveResponse(
      Response.json(
        {
          success: false,
          message: "Session expired",
          data: null,
          error: {
            code: "SESSION_EXPIRED",
            details: [],
          },
          requestId: "fixture-session-expired",
        },
        {
          status: 401,
        },
      ),
    );

    await expect(request).rejects.toMatchObject({
      kind: "cancelled",
      code: "REQUEST_CANCELLED",
    });
  });
});

describe("Request ID consistency", () => {
  it.each([
    ["fixture-001", "fixture-001", "fixture-001"],
    ["fixture-001", "fixture-002", null],
    ["fixture-001", "invalid body id", "fixture-001"],
    ["invalid header id", "fixture-002", "fixture-002"],
    [null, "fixture-002", "fixture-002"],
    [null, "invalid body id", null],
    ["invalid header id", "invalid body id", null],
  ])("reconciles header %s and body %s", async (headerId, bodyId, expected) => {
    const headers = new Headers();

    if (headerId !== null) {
      headers.set("X-Request-Id", headerId);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            success: true,
            message: "OK",
            data: { status: "healthy" },
            requestId: bodyId,
          },
          { headers },
        ),
      ),
    );

    const result = await apiGet("/health", schema);

    expect(result.requestId).toBe(expected);
    expect(result.status).toBe(200);
    expect(result.data).toEqual({ status: "healthy" });
  });

  it("suppresses conflicting IDs without changing HTTP error behavior", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        {
          success: false,
          message: "Internal diagnostic fixture",
          data: null,
          error: {
            code: "SERVICE_UNAVAILABLE",
            details: [],
          },
          requestId: "fixture-body-001",
        },
        {
          status: 503,
          headers: {
            "X-Request-Id": "fixture-header-001",
            "Retry-After": "10",
          },
        },
      ),
    );

    vi.stubGlobal("fetch", fetchMock);

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "http",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      requestId: null,
      retryAfterMs: 10000,
      message: "The service is temporarily unavailable.",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves the header ID for malformed JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{invalid", {
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": "fixture-header-001",
          },
        }),
      ),
    );

    await expect(apiGet("/health", schema)).rejects.toMatchObject({
      kind: "invalid-response",
      requestId: "fixture-header-001",
    });
  });
});
