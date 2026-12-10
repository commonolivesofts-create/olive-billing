import type { ApiError } from "./errors";

type SessionFailureListener = (error: ApiError) => void;

let sessionGeneration = 0;

const listeners = new Set<SessionFailureListener>();

const excludedEndpoints = new Set([
  "/health",
  "/ready",
  "/auth/csrf-token",
  "/auth/login",
  "/auth/me",
  "/auth/logout",
  "/auth/change-password",
]);

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function advanceSessionGeneration(): void {
  sessionGeneration += 1;
}

export function subscribeToSessionFailures(
  listener: SessionFailureListener,
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function notifySessionFailure(
  path: string,
  error: ApiError,
  generation: number,
): void {
  if (
    generation !== sessionGeneration ||
    excludedEndpoints.has(path) ||
    error.kind !== "http"
  ) {
    return;
  }

  const expired =
    error.status === 401 &&
    (error.code === "UNAUTHENTICATED" || error.code === "SESSION_EXPIRED");

  const csrfInvalid = error.status === 403 && error.code === "CSRF_INVALID";

  if (!expired && !csrfInvalid) {
    return;
  }

  for (const listener of listeners) {
    listener(error);
  }
}
