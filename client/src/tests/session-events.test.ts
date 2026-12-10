import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../api/errors";

import {
  advanceSessionGeneration,
  getSessionGeneration,
  notifySessionFailure,
  subscribeToSessionFailures,
} from "../api/sessionEvents";

const subscriptions: Array<() => void> = [];

function subscribe() {
  const listener = vi.fn();

  subscriptions.push(subscribeToSessionFailures(listener));

  return listener;
}

function failure(status: number, code: string) {
  return new ApiError("Fixture error", {
    kind: "http",
    method: "GET",
    status,
    code,
  });
}

afterEach(() => {
  for (const unsubscribe of subscriptions.splice(0)) {
    unsubscribe();
  }

  advanceSessionGeneration();
});

describe("Centralized session notifications", () => {
  it.each([
    [401, "SESSION_EXPIRED"],
    [401, "UNAUTHENTICATED"],
    [403, "CSRF_INVALID"],
  ] as const)("notifies protected request failures: %s %s", (status, code) => {
    const listener = subscribe();
    const error = failure(status, code);

    notifySessionFailure("/customers", error, getSessionGeneration());

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(error);
  });

  it.each([
    [401, "INVALID_CREDENTIALS"],
    [403, "FORBIDDEN"],
    [422, "VALIDATION_ERROR"],
    [429, "RATE_LIMIT_EXCEEDED"],
    [503, "SERVICE_UNAVAILABLE"],
  ] as const)("ignores unrelated errors: %s %s", (status, code) => {
    const listener = subscribe();

    notifySessionFailure(
      "/customers",
      failure(status, code),
      getSessionGeneration(),
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it.each([
    "/health",
    "/ready",
    "/auth/me",
    "/auth/login",
    "/auth/logout",
    "/auth/csrf-token",
    "/auth/change-password",
  ])("excludes independently managed endpoint %s", (path) => {
    const listener = subscribe();

    notifySessionFailure(
      path,
      failure(401, "SESSION_EXPIRED"),
      getSessionGeneration(),
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores responses from an earlier session generation", () => {
    const listener = subscribe();
    const previous = getSessionGeneration();

    advanceSessionGeneration();

    notifySessionFailure(
      "/customers",
      failure(401, "SESSION_EXPIRED"),
      previous,
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it("stops notifications after unsubscribe", () => {
    const listener = vi.fn();

    const unsubscribe = subscribeToSessionFailures(listener);

    unsubscribe();

    notifySessionFailure(
      "/customers",
      failure(401, "SESSION_EXPIRED"),
      getSessionGeneration(),
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it("does not classify network failures as session expiry", () => {
    const listener = subscribe();

    notifySessionFailure(
      "/customers",
      new ApiError("Fixture network failure", {
        kind: "network",
        method: "GET",
        code: "NETWORK_ERROR",
      }),
      getSessionGeneration(),
    );

    expect(listener).not.toHaveBeenCalled();
  });
});
