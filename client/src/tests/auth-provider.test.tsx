import { StrictMode, type ReactNode } from "react";

import { act, renderHook, waitFor } from "@testing-library/react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../auth/AuthProvider";
import { useAuth } from "../auth/useAuth";

import { clearCsrfToken, getCsrfToken } from "../api/csrf";
import { ApiError } from "../api/errors";
import {
  getSessionGeneration,
  notifySessionFailure,
} from "../api/sessionEvents";
const user = {
  id: "1",
  name: "Test User",
  email: "admin@example.com",
};

const credentials = {
  email: user.email,
  password: "Test password!",
};

const passwordChange = {
  currentPassword: "Test password!",
  newPassword: "New test password!",
};

const requestId = "00000000-0000-4000-8000-000000000001";

function success(data: unknown) {
  return new Response(
    JSON.stringify({
      success: true,
      message: "Success",
      data,
      requestId,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
        "Cache-Control": "no-store",
      },
    },
  );
}

function failure(status: number, code: string) {
  return new Response(
    JSON.stringify({
      success: false,
      message: "Request failed",
      data: null,
      error: {
        code,
        details: [],
      },
      requestId,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
        "Cache-Control": "no-store",
      },
    },
  );
}

function createFetchMock() {
  const fetchMock = vi.fn<typeof fetch>();

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

function authenticatedResponses(fetchMock: ReturnType<typeof createFetchMock>) {
  fetchMock
    .mockResolvedValueOnce(success({ user }))
    .mockResolvedValueOnce(success({ csrfToken: "authenticated-token" }));
}

function anonymousResponse(fetchMock: ReturnType<typeof createFetchMock>) {
  fetchMock.mockResolvedValueOnce(failure(401, "UNAUTHENTICATED"));
}

function setup(strictMode = false) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
      mutations: {
        retry: false,
      },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    const content = (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );

    return strictMode ? <StrictMode>{content}</StrictMode> : content;
  }

  return {
    ...renderHook(() => useAuth(), {
      wrapper: Wrapper,
    }),
    queryClient,
  };
}

function requestPaths(fetchMock: ReturnType<typeof createFetchMock>) {
  return fetchMock.mock.calls.map(([url]) => String(url));
}

function postCount(
  fetchMock: ReturnType<typeof createFetchMock>,
  path: string,
) {
  return fetchMock.mock.calls.filter(
    ([url, options]) =>
      String(url) === `/api/v1/auth/${path}` && options?.method === "POST",
  ).length;
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

afterEach(() => {
  clearCsrfToken();
  vi.unstubAllGlobals();
});

describe("Authentication session restoration", () => {
  it("restores an existing authenticated session", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup();

    expect(result.current.state.status).toBe("initializing");

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: "authenticated",
        user,
      });

      expect(result.current.operation).toBeNull();
    });

    expect(getCsrfToken()).toBe("authenticated-token");

    expect(requestPaths(fetchMock)).toEqual([
      "/api/v1/auth/me",
      "/api/v1/auth/csrf-token",
    ]);
  });

  it.each(["UNAUTHENTICATED", "SESSION_EXPIRED"])(
    "clears authentication for %s",
    async (code) => {
      const fetchMock = createFetchMock();

      fetchMock.mockResolvedValueOnce(failure(401, code));

      clearCsrfToken();

      const { result } = setup();

      await waitFor(() => {
        expect(result.current.state).toEqual({
          status: "unauthenticated",
          user: null,
        });
      });

      expect(getCsrfToken()).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("does not expose an authenticated user before CSRF is ready", async () => {
    const fetchMock = createFetchMock();
    const tokenResponse = deferred<Response>();

    fetchMock
      .mockResolvedValueOnce(success({ user }))
      .mockReturnValueOnce(tokenResponse.promise);

    const { result } = setup();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    expect(result.current.state).toEqual({
      status: "initializing",
      user: null,
    });

    await act(async () => {
      tokenResponse.resolve(success({ csrfToken: "ready-token" }));
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
    });
  });

  it("handles network failure without reporting confirmed logout", async () => {
    const fetchMock = createFetchMock();

    fetchMock.mockRejectedValueOnce(new TypeError("Network failure"));

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: "unavailable",
        user: null,
      });
    });

    expect(getCsrfToken()).toBeNull();
  });

  it("handles server unavailability separately from session expiry", async () => {
    const fetchMock = createFetchMock();

    fetchMock.mockResolvedValueOnce(failure(503, "SERVICE_UNAVAILABLE"));

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unavailable");
    });
  });

  it("does not duplicate startup requests in StrictMode", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup(true);

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("Authentication login lifecycle", () => {
  it("initializes CSRF and refreshes it after login", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockResolvedValueOnce(success({ user }))
      .mockResolvedValueOnce(success({ csrfToken: "rotated-token" }));

    await act(async () => {
      await result.current.login(credentials);
    });

    expect(result.current.state).toEqual({
      status: "authenticated",
      user,
    });

    expect(getCsrfToken()).toBe("rotated-token");

    const options = fetchMock.mock.calls[2][1];

    expect(new Headers(options?.headers).get("X-CSRF-Token")).toBe(
      "anonymous-token",
    );

    expect(postCount(fetchMock, "login")).toBe(1);
  });

  it("preserves the unauthenticated state for invalid credentials", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockResolvedValueOnce(failure(401, "INVALID_CREDENTIALS"));

    await act(async () => {
      await expect(result.current.login(credentials)).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
    });

    expect(result.current.state.status).toBe("unauthenticated");

    expect(postCount(fetchMock, "login")).toBe(1);
  });

  it("refreshes an invalid CSRF token without replaying login", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "old-token" }))
      .mockResolvedValueOnce(failure(403, "CSRF_INVALID"))
      .mockResolvedValueOnce(success({ csrfToken: "fresh-token" }));

    await act(async () => {
      await expect(result.current.login(credentials)).rejects.toMatchObject({
        code: "CSRF_INVALID",
      });
    });

    expect(getCsrfToken()).toBe("fresh-token");
    expect(postCount(fetchMock, "login")).toBe(1);

    expect(result.current.state.status).toBe("unauthenticated");
  });

  it("verifies an uncertain login outcome without replaying credentials", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockRejectedValueOnce(new TypeError("Connection lost"));

    authenticatedResponses(fetchMock);

    await act(async () => {
      await expect(result.current.login(credentials)).rejects.toMatchObject({
        kind: "network",
      });
    });

    expect(result.current.state.status).toBe("authenticated");

    expect(getCsrfToken()).toBe("authenticated-token");

    expect(postCount(fetchMock, "login")).toBe(1);
  });

  it("recovers when post-login CSRF refresh fails", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockResolvedValueOnce(success({ user }))
      .mockRejectedValueOnce(new TypeError("Connection lost"));

    authenticatedResponses(fetchMock);

    await act(async () => {
      await expect(result.current.login(credentials)).rejects.toMatchObject({
        kind: "network",
      });
    });

    expect(result.current.state.status).toBe("authenticated");

    expect(getCsrfToken()).toBe("authenticated-token");

    expect(postCount(fetchMock, "login")).toBe(1);
  });

  it("prevents duplicate login submissions", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    const loginResponse = deferred<Response>();

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockReturnValueOnce(loginResponse.promise)
      .mockResolvedValueOnce(success({ csrfToken: "rotated-token" }));

    await act(async () => {
      const firstLogin = result.current.login(credentials);

      await expect(result.current.login(credentials)).rejects.toMatchObject({
        code: "AUTH_OPERATION_IN_PROGRESS",
      });

      loginResponse.resolve(success({ user }));

      await firstLogin;
    });

    expect(postCount(fetchMock, "login")).toBe(1);

    expect(result.current.state.status).toBe("authenticated");
  });
});

describe("Authentication logout and password change", () => {
  it("clears user, CSRF and sensitive cache after logout", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result, queryClient } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    queryClient.setQueryData(["private-records"], ["sensitive-data"]);

    fetchMock.mockResolvedValueOnce(success({}));

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.state).toEqual({
      status: "unauthenticated",
      user: null,
    });

    expect(getCsrfToken()).toBeNull();

    expect(queryClient.getQueryData(["private-records"])).toBeUndefined();

    expect(postCount(fetchMock, "logout")).toBe(1);
  });

  it("requires fresh login after password change", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result, queryClient } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    queryClient.setQueryData(["private-records"], ["sensitive-data"]);

    fetchMock.mockResolvedValueOnce(success({}));

    await act(async () => {
      await result.current.changePassword(passwordChange);
    });

    expect(result.current.state.status).toBe("unauthenticated");

    expect(getCsrfToken()).toBeNull();

    expect(queryClient.getQueryData(["private-records"])).toBeUndefined();

    expect(postCount(fetchMock, "change-password")).toBe(1);
  });

  it("retains the session after a rejected password change", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock.mockResolvedValueOnce(failure(422, "VALIDATION_ERROR"));

    await act(async () => {
      await expect(
        result.current.changePassword(passwordChange),
      ).rejects.toMatchObject({
        code: "VALIDATION_ERROR",
      });
    });

    expect(result.current.state.status).toBe("authenticated");

    expect(getCsrfToken()).toBe("authenticated-token");

    expect(postCount(fetchMock, "change-password")).toBe(1);
  });

  it("verifies uncertain logout without replaying the request", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock.mockRejectedValueOnce(new TypeError("Connection lost"));

    anonymousResponse(fetchMock);

    await act(async () => {
      await expect(result.current.logout()).rejects.toMatchObject({
        kind: "network",
      });
    });

    expect(result.current.state.status).toBe("unauthenticated");

    expect(getCsrfToken()).toBeNull();
    expect(postCount(fetchMock, "logout")).toBe(1);
  });

  it("verifies uncertain password change without replay", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock.mockRejectedValueOnce(new TypeError("Connection lost"));

    anonymousResponse(fetchMock);

    await act(async () => {
      await expect(
        result.current.changePassword(passwordChange),
      ).rejects.toMatchObject({
        kind: "network",
      });
    });

    expect(result.current.state.status).toBe("unauthenticated");

    expect(getCsrfToken()).toBeNull();

    expect(postCount(fetchMock, "change-password")).toBe(1);
  });
});

describe("Authentication recovery and security", () => {
  it("restores the session when connectivity returns", async () => {
    const fetchMock = createFetchMock();

    fetchMock.mockRejectedValueOnce(new TypeError("Offline"));

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unavailable");
      expect(result.current.operation).toBeNull();
    });

    authenticatedResponses(fetchMock);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
    });

    expect(getCsrfToken()).toBe("authenticated-token");
  });

  it("clears authentication when reconnection detects expiry", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result, queryClient } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    queryClient.setQueryData(["private-records"], ["sensitive-data"]);

    fetchMock.mockResolvedValueOnce(failure(401, "SESSION_EXPIRED"));

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
    });

    expect(getCsrfToken()).toBeNull();

    expect(queryClient.getQueryData(["private-records"])).toBeUndefined();
  });

  it("refreshes CSRF for an authenticated session", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ user }))
      .mockResolvedValueOnce(success({ csrfToken: "refreshed-token" }));

    await act(async () => {
      await result.current.refreshCsrfToken();
    });

    expect(getCsrfToken()).toBe("refreshed-token");

    expect(requestPaths(fetchMock).slice(-2)).toEqual([
      "/api/v1/auth/me",
      "/api/v1/auth/csrf-token",
    ]);

    expect(result.current.state.status).toBe("authenticated");
  });
  it("invalidates an expired authenticated session", async () => {
    const fetchMock = createFetchMock();

    authenticatedResponses(fetchMock);

    const { result, queryClient } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("authenticated");
      expect(result.current.operation).toBeNull();
    });

    queryClient.setQueryData(["private-records"], ["sensitive-data"]);

    act(() => {
      notifySessionFailure(
        "/customers",
        new ApiError("Session expired.", {
          kind: "http",
          method: "GET",
          status: 401,
          code: "SESSION_EXPIRED",
        }),
        getSessionGeneration(),
      );
    });

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: "unauthenticated",
        user: null,
      });
    });

    expect(getCsrfToken()).toBeNull();
    expect(queryClient.getQueryData(["private-records"])).toBeUndefined();
  });

  it("prevents late restoration from reviving an invalidated session", async () => {
    const fetchMock = createFetchMock();
    const pendingResponse = deferred<Response>();

    fetchMock.mockReturnValueOnce(pendingResponse.promise);

    const { result } = setup();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const signal = fetchMock.mock.calls[0][1]?.signal;

    await act(async () => {
      await result.current.invalidateSession();
    });

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      pendingResponse.resolve(success({ user }));
    });

    expect(result.current.state).toEqual({
      status: "unauthenticated",
      user: null,
    });

    expect(getCsrfToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("cancels in-flight restoration when unmounted", async () => {
    const fetchMock = createFetchMock();
    const pendingResponse = deferred<Response>();

    fetchMock.mockReturnValueOnce(pendingResponse.promise);

    const { unmount } = setup();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const signal = fetchMock.mock.calls[0][1]?.signal;

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      pendingResponse.resolve(success({ user }));
    });

    expect(getCsrfToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not write authentication data to browser storage", async () => {
    const fetchMock = createFetchMock();

    const storageSpy = vi.spyOn(Storage.prototype, "setItem");

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    fetchMock
      .mockResolvedValueOnce(success({ csrfToken: "anonymous-token" }))
      .mockResolvedValueOnce(success({ user }))
      .mockResolvedValueOnce(success({ csrfToken: "rotated-token" }))
      .mockResolvedValueOnce(success({}));

    await act(async () => {
      await result.current.login(credentials);
      await result.current.logout();
    });

    expect(storageSpy).not.toHaveBeenCalled();
  });

  it("rejects logout without an authenticated session", async () => {
    const fetchMock = createFetchMock();

    anonymousResponse(fetchMock);

    const { result } = setup();

    await waitFor(() => {
      expect(result.current.state.status).toBe("unauthenticated");
      expect(result.current.operation).toBeNull();
    });

    await expect(result.current.logout()).rejects.toMatchObject({
      code: "AUTH_STATE_INVALID",
    });

    expect(postCount(fetchMock, "logout")).toBe(0);
  });
});
