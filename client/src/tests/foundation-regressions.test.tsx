import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { apiGet } from "../api/client";
import { ApiError } from "../api/errors";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Dialog from "../components/ui/Dialog";
import LoadingSkeleton from "../components/ui/LoadingSkeleton";
import LoadingState from "../components/ui/LoadingState";
import { queryClient, shouldRetryQuery } from "../config/queryClient";
import { useSystemHealth, useSystemReadiness } from "../hooks/useSystemHealth";
import useValidatedForm from "../hooks/useValidatedForm";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const formSchema = z.object({ name: z.string().min(1, "Name is required") });

function useFixtureForm() {
  return useValidatedForm({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "" },
  });
}

describe("Validated form submission", () => {
  it("rejects invalid input and releases the submission lock", async () => {
    const { result } = renderHook(useFixtureForm);
    const onValid = vi.fn();
    const onInvalid = vi.fn();

    await act(async () => {
      await result.current.createSubmitHandler(onValid, onInvalid)();
    });

    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith(
      expect.objectContaining({
        name: expect.objectContaining({ message: "Name is required" }),
      }),
      undefined,
    );
    expect(result.current.isProcessing).toBe(false);
  });

  it("prevents duplicate asynchronous submissions", async () => {
    const { result } = renderHook(useFixtureForm);
    const pending = deferred();
    const onValid = vi.fn(() => pending.promise);
    act(() => result.current.form.setValue("name", "Fixture customer"));
    const submit = result.current.createSubmitHandler(onValid);
    let first!: Promise<void>;

    await act(async () => {
      first = submit();
      await submit();
    });

    expect(onValid).toHaveBeenCalledTimes(1);
    expect(onValid).toHaveBeenCalledWith(
      { name: "Fixture customer" },
      undefined,
    );
    expect(result.current.isProcessing).toBe(true);

    await act(async () => {
      pending.resolve();
      await first;
    });
    expect(result.current.isProcessing).toBe(false);
  });

  it("allows another submission after a rejected submission", async () => {
    const { result } = renderHook(useFixtureForm);
    act(() => result.current.form.setValue("name", "Fixture customer"));
    const onValid = vi
      .fn()
      .mockRejectedValueOnce(new Error("Fixture rejection"))
      .mockResolvedValueOnce(undefined);

    await act(async () => {
      await expect(
        result.current.createSubmitHandler(onValid)(),
      ).rejects.toThrow("Fixture rejection");
    });
    expect(result.current.isProcessing).toBe(false);

    await act(async () => {
      await result.current.createSubmitHandler(onValid)();
    });
    expect(onValid).toHaveBeenCalledTimes(2);
    expect(result.current.isProcessing).toBe(false);
  });
});

describe("Dialog interaction", () => {
  it("associates its accessible title and description and restores focus", () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    const onClose = vi.fn();
    try {
      const { rerender } = render(
        <Dialog
          open
          title="Fixture dialog"
          description="Review details"
          onClose={onClose}
        >
          Content
        </Dialog>,
      );
      const dialog = screen.getByRole("dialog", { name: "Fixture dialog" });
      expect(dialog).toHaveAccessibleDescription("Review details");
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(
        screen.getByRole("heading", { name: "Fixture dialog" }),
      ).toHaveFocus();
      rerender(
        <Dialog open={false} title="Fixture dialog" onClose={onClose}>
          Content
        </Dialog>,
      );
      expect(dialog).not.toHaveAttribute("open");
      expect(trigger).toHaveFocus();
    } finally {
      trigger.remove();
    }
  });

  it("handles cancel and backdrop events according to its options", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open title="Fixture dialog" onClose={onClose}>
        Content
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    const cancel = new Event("cancel", { bubbles: true, cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(
      <Dialog
        open
        title="Fixture dialog"
        closeOnEscape={false}
        closeOnBackdrop
        onClose={onClose}
      >
        Content
      </Dialog>,
    );
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    fireEvent.click(screen.getByText("Content"));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("blocks all close actions while busy", () => {
    const onClose = vi.fn();
    render(
      <Dialog
        open
        busy
        closeOnBackdrop
        title="Fixture dialog"
        onClose={onClose}
      >
        Content
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-busy", "true");
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    fireEvent.click(dialog);
    const close = screen.getByRole("button", { name: "Close dialog" });
    expect(close).toBeDisabled();
    fireEvent.click(close);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("blocks repeated confirmation until the pending action completes", async () => {
    const pending = deferred();
    const onConfirm = vi.fn(() => pending.promise);
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Confirm action"
        message="Continue?"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    const confirm = screen.getByRole("button", { name: "Confirm" });
    fireEvent.click(confirm);
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Loading indicators", () => {
  it("announces loading without exposing decorative spinner content", () => {
    render(<LoadingState title="Loading records" description="Please wait" />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading records");
    expect(status).toHaveTextContent("Please wait");
    expect(status.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("bounds table skeleton dimensions and hides placeholders from assistive technology", () => {
    render(
      <LoadingSkeleton
        variant="table"
        rows={1000}
        columns={1000}
        label="Loading table"
      />,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading table");
    const placeholders = status.querySelector("[aria-hidden='true']");
    expect(placeholders).not.toBeNull();
    expect(placeholders?.querySelectorAll("[style]")).toHaveLength(21);
    expect(
      placeholders?.querySelectorAll(".motion-safe\\:animate-pulse"),
    ).toHaveLength(252);
  });
});

function successResponse(status: "healthy" | "ready") {
  return Response.json({
    success: true,
    message: "OK",
    data: { status },
    requestId: "fixture-system",
  });
}

function failureResponse(status: number, code: string) {
  return Response.json(
    {
      success: false,
      message: "Internal fixture",
      data: null,
      error: { code, details: [] },
      requestId: "fixture-system-error",
    },
    { status },
  );
}

const clients: QueryClient[] = [];

function createQueryWrapper() {
  const client = new QueryClient({
    defaultOptions: queryClient.getDefaultOptions(),
  });
  clients.push(client);
  return function TestQueryProvider({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  vi.useRealTimers();
});

describe("System query integration with controlled HTTP fixtures", () => {
  it("loads health and readiness through the centralized API client", async () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        successResponse(url.endsWith("/ready") ? "ready" : "healthy"),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(
      () => ({ health: useSystemHealth(), readiness: useSystemReadiness() }),
      { wrapper: createQueryWrapper() },
    );
    await waitFor(
      () => {
        expect(result.current.health.isSuccess).toBe(true);
        expect(result.current.readiness.isSuccess).toBe(true);
      },
      { timeout: 5000 },
    );
    expect(result.current.health.data?.data.status).toBe("healthy");
    expect(result.current.readiness.data?.data.status).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/health",
      expect.objectContaining({
        method: "GET",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/ready",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("does not fetch when a query is disabled", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useSystemHealth(false), {
      wrapper: createQueryWrapper(),
    });
    expect(result.current.fetchStatus).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries a transient readiness failure once and then recovers", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failureResponse(503, "SERVICE_UNAVAILABLE"))
      .mockResolvedValueOnce(successResponse("ready"));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useSystemReadiness(), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true), {
      timeout: 5000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.data?.data.status).toBe("ready");
  });

  it("stops after one retry and supports manual recovery", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failureResponse(503, "SERVICE_UNAVAILABLE"))
      .mockResolvedValueOnce(failureResponse(503, "SERVICE_UNAVAILABLE"))
      .mockResolvedValueOnce(successResponse("ready"));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useSystemReadiness(), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isError).toBe(true), {
      timeout: 5000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.failureCount).toBe(2);
    expect(result.current.error).toMatchObject({
      message: "The service is temporarily unavailable.",
      requestId: "fixture-system-error",
    });
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([
    [401, "UNAUTHENTICATED"],
    [429, "RATE_LIMIT_EXCEEDED"],
    [500, "INTERNAL_ERROR"],
  ] as const)("does not retry HTTP %s", async (status, code) => {
    const fetchMock = vi.fn().mockResolvedValue(failureResponse(status, code));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useSystemHealth(), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isError).toBe(true), {
      timeout: 5000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.error).toMatchObject({ status, code });
  });
});

const healthSchema = z.object({ status: z.literal("healthy") });

describe("API cancellation and response-body timeout regression", () => {
  it.each([
    [503, true],
    [429, false],
    [401, false],
    [500, false],
  ] as const)(
    "preserves HTTP %s metadata when the body times out",
    async (status, retryable) => {
      vi.useFakeTimers();
      const response = new Response("{}", {
        status,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "10",
          "X-Request-Id": "fixture-body-timeout",
        },
      });
      const fetchMock = vi.fn((_url: string, options: RequestInit) => {
        vi.spyOn(response, "json").mockImplementation(
          () =>
            new Promise((_resolve, reject) => {
              options.signal?.addEventListener(
                "abort",
                () => reject(new DOMException("Aborted", "AbortError")),
                { once: true },
              );
            }),
        );
        return Promise.resolve(response);
      });
      vi.stubGlobal("fetch", fetchMock);
      const outcome = apiGet("/health", healthSchema, { timeoutMs: 100 }).catch(
        (error: unknown) => error,
      );
      await vi.advanceTimersByTimeAsync(100);
      const error = await outcome;
      expect(response.json).toHaveBeenCalledTimes(1);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        kind: "timeout",
        status,
        requestId: "fixture-body-timeout",
        retryAfterMs: 10000,
      });
      expect(shouldRetryQuery(0, error)).toBe(retryable);
    },
  );

  it("passes an already-aborted signal to fetch and reports cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn((_url: string, options: RequestInit) => {
      expect(options.signal?.aborted).toBe(true);
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      apiGet("/health", healthSchema, { signal: controller.signal }),
    ).rejects.toMatchObject({ kind: "cancelled", code: "REQUEST_CANCELLED" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("Environment configuration", () => {
  it("defaults to the relative API base and freezes configuration", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    const { env } = await import("../config/env");
    expect(env.apiBaseUrl).toBe("/api/v1");
    expect(Object.isFrozen(env)).toBe(true);
  });

  it("accepts the approved relative API base", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "/api/v1");
    const { env } = await import("../config/env");
    expect(env.apiBaseUrl).toBe("/api/v1");
  });

  it.each(["https://example.com/api/v1", "/api/v2", ""])(
    "rejects unapproved API base %s",
    async (value) => {
      vi.resetModules();
      vi.stubEnv("VITE_API_BASE_URL", value);
      await expect(import("../config/env")).rejects.toThrow(
        "VITE_API_BASE_URL must be /api/v1",
      );
    },
  );
});
