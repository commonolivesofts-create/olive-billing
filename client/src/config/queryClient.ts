import { QueryClient } from "@tanstack/react-query";

import { ApiError, isRetryableReadError } from "../api/errors";

export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (failureCount >= 1) {
    return false;
  }

  if (!isRetryableReadError(error)) {
    return false;
  }

  if (
    error instanceof ApiError &&
    error.retryAfterMs !== null &&
    error.retryAfterMs > 30_000
  ) {
    return false;
  }

  return true;
}

export function getQueryRetryDelay(
  _attemptIndex: number,
  error: unknown,
): number {
  if (error instanceof ApiError && error.retryAfterMs !== null) {
    return Math.max(1000, error.retryAfterMs);
  }

  return 1000;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      gcTime: 5 * 60 * 1000,
      retry: shouldRetryQuery,
      retryDelay: getQueryRetryDelay,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      networkMode: "always",
    },

    mutations: {
      retry: false,
      networkMode: "always",
    },
  },
});
