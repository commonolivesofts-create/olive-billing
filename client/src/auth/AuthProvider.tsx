import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useQueryClient } from "@tanstack/react-query";

import * as authApi from "../api/auth";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";

import { ApiError } from "../api/errors";

import type { ChangePasswordRequest, LoginRequest } from "../api/auth.schemas";

import { AuthContext } from "./AuthContext";

import type { AuthOperation, AuthState } from "./auth.types";
import {
  advanceSessionGeneration,
  subscribeToSessionFailures,
} from "../api/sessionEvents";

interface AuthProviderProps {
  children: ReactNode;
}

interface ActiveOperation {
  controller: AbortController;
  operation: AuthOperation;
}

function isSessionExpired(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.kind === "http" &&
    error.status === 401 &&
    ["UNAUTHENTICATED", "SESSION_EXPIRED"].includes(error.code)
  );
}

function isUncertainFailure(error: unknown): boolean {
  return (
    !(error instanceof ApiError) ||
    error.kind !== "http" ||
    error.status === null ||
    error.status >= 500
  );
}

function isCsrfInvalid(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.kind === "http" &&
    error.status === 403 &&
    error.code === "CSRF_INVALID"
  );
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();

  const [state, setState] = useState<AuthState>({
    status: "initializing",
    user: null,
  });

  const [operation, setOperation] = useState<AuthOperation | null>(null);

  const stateRef = useRef<AuthState>({
    status: "initializing",
    user: null,
  });

  const activeRef = useRef<ActiveOperation | null>(null);

  const mountedRef = useRef(false);

  const updateState = useCallback((nextState: AuthState) => {
    stateRef.current = nextState;

    if (mountedRef.current) {
      setState(nextState);
    }
  }, []);

  const isCurrent = useCallback((active: ActiveOperation): boolean => {
    return (
      mountedRef.current &&
      activeRef.current === active &&
      !active.controller.signal.aborted
    );
  }, []);

  const assertCurrent = useCallback(
    (active: ActiveOperation) => {
      if (!isCurrent(active)) {
        throw new ApiError("Request cancelled.", {
          kind: "cancelled",
          method: "GET",
          code: "REQUEST_CANCELLED",
        });
      }
    },
    [isCurrent],
  );

  const beginOperation = useCallback(
    (nextOperation: AuthOperation): ActiveOperation => {
      if (!mountedRef.current || activeRef.current) {
        throw new ApiError(
          "An authentication operation is already in progress.",
          {
            kind: "configuration",
            method: "POST",
            code: "AUTH_OPERATION_IN_PROGRESS",
          },
        );
      }

      const active: ActiveOperation = {
        controller: new AbortController(),
        operation: nextOperation,
      };

      activeRef.current = active;
      setOperation(nextOperation);
      return active;
    },
    [],
  );

  const finishOperation = useCallback((active: ActiveOperation) => {
    if (activeRef.current === active) {
      activeRef.current = null;

      if (mountedRef.current) {
        setOperation(null);
      }
    }
  }, []);

  const clearSessionData = useCallback(async () => {
    advanceSessionGeneration();
    clearCsrfToken();

    const filters = {
      predicate: (query: { queryKey: readonly unknown[] }) => {
        const key = query.queryKey;

        const isPublicSystemQuery =
          key.length === 2 &&
          key[0] === "system" &&
          (key[1] === "health" || key[1] === "readiness");

        return !isPublicSystemQuery;
      },
    };

    const cancellation = queryClient.cancelQueries(filters);

    queryClient.removeQueries(filters);
    queryClient.getMutationCache().clear();

    await cancellation;
  }, [queryClient]);

  const transitionTo = useCallback(
    async (
      active: ActiveOperation,
      status: "unauthenticated" | "unavailable",
    ) => {
      assertCurrent(active);

      updateState({
        status,
        user: null,
      });

      await clearSessionData();

      assertCurrent(active);
    },
    [assertCurrent, clearSessionData, updateState],
  );

  const loadCsrfToken = useCallback(
    async (active: ActiveOperation) => {
      const response = await authApi.getAuthCsrfToken(active.controller.signal);

      assertCurrent(active);

      setCsrfToken(response.data.csrfToken);
    },
    [assertCurrent],
  );

  const verifySession = useCallback(
    async (active: ActiveOperation) => {
      assertCurrent(active);

      updateState({
        status: "initializing",
        user: null,
      });

      await clearSessionData();

      assertCurrent(active);

      try {
        const response = await authApi.getCurrentUser(active.controller.signal);

        assertCurrent(active);

        await loadCsrfToken(active);

        assertCurrent(active);

        updateState({
          status: "authenticated",
          user: response.data.user,
        });
      } catch (error) {
        if (!isCurrent(active)) {
          return;
        }

        await transitionTo(
          active,
          isSessionExpired(error) ? "unauthenticated" : "unavailable",
        );
      }
    },
    [
      assertCurrent,
      clearSessionData,
      isCurrent,
      loadCsrfToken,
      transitionTo,
      updateState,
    ],
  );

  const restoreSession = useCallback(async () => {
    const active = beginOperation("restore");

    try {
      await verifySession(active);
    } finally {
      finishOperation(active);
    }
  }, [beginOperation, finishOperation, verifySession]);

  const recoverMutationFailure = useCallback(
    async (active: ActiveOperation, error: unknown) => {
      if (!isCurrent(active)) {
        return;
      }

      if (isSessionExpired(error)) {
        await transitionTo(active, "unauthenticated");
        return;
      }

      if (isCsrfInvalid(error)) {
        clearCsrfToken();

        if (stateRef.current.status === "authenticated") {
          await verifySession(active);
          return;
        }

        try {
          await loadCsrfToken(active);
        } catch {
          if (isCurrent(active)) {
            await verifySession(active);
          }
        }

        return;
      }

      if (isUncertainFailure(error)) {
        await verifySession(active);
      }
    },
    [isCurrent, loadCsrfToken, transitionTo, verifySession],
  );

  const login = useCallback(
    async (credentials: LoginRequest) => {
      if (stateRef.current.status !== "unauthenticated") {
        throw new ApiError("Verify your session before signing in.", {
          kind: "configuration",
          method: "POST",
          code: "AUTH_STATE_INVALID",
        });
      }

      const active = beginOperation("login");

      let loginSucceeded = false;

      try {
        await clearSessionData();

        assertCurrent(active);

        await loadCsrfToken(active);

        const response = await authApi.login(
          credentials,
          active.controller.signal,
        );

        loginSucceeded = true;

        assertCurrent(active);

        clearCsrfToken();

        await loadCsrfToken(active);

        assertCurrent(active);

        updateState({
          status: "authenticated",
          user: response.data.user,
        });
      } catch (error) {
        if (isCurrent(active)) {
          if (loginSucceeded) {
            await verifySession(active);
          } else {
            await recoverMutationFailure(active, error);
          }
        }

        throw error;
      } finally {
        finishOperation(active);
      }
    },
    [
      assertCurrent,
      beginOperation,
      clearSessionData,
      finishOperation,
      isCurrent,
      loadCsrfToken,
      recoverMutationFailure,
      updateState,
      verifySession,
    ],
  );

  const logout = useCallback(async () => {
    if (stateRef.current.status !== "authenticated") {
      throw new ApiError("An authenticated session is required.", {
        kind: "configuration",
        method: "POST",
        code: "AUTH_STATE_INVALID",
      });
    }

    const active = beginOperation("logout");

    try {
      await authApi.logout(active.controller.signal);

      assertCurrent(active);

      await transitionTo(active, "unauthenticated");
    } catch (error) {
      await recoverMutationFailure(active, error);
      throw error;
    } finally {
      finishOperation(active);
    }
  }, [
    assertCurrent,
    beginOperation,
    finishOperation,
    recoverMutationFailure,
    transitionTo,
  ]);

  const changePassword = useCallback(
    async (credentials: ChangePasswordRequest) => {
      if (stateRef.current.status !== "authenticated") {
        throw new ApiError("An authenticated session is required.", {
          kind: "configuration",
          method: "POST",
          code: "AUTH_STATE_INVALID",
        });
      }

      const active = beginOperation("change-password");

      try {
        await authApi.changePassword(credentials, active.controller.signal);

        assertCurrent(active);

        await transitionTo(active, "unauthenticated");
      } catch (error) {
        await recoverMutationFailure(active, error);
        throw error;
      } finally {
        finishOperation(active);
      }
    },
    [
      assertCurrent,
      beginOperation,
      finishOperation,
      recoverMutationFailure,
      transitionTo,
    ],
  );

  const refreshCsrfToken = useCallback(async () => {
    if (stateRef.current.status !== "authenticated") {
      throw new ApiError("An authenticated session is required.", {
        kind: "configuration",
        method: "GET",
        code: "AUTH_STATE_INVALID",
      });
    }

    const active = beginOperation("refresh");

    try {
      clearCsrfToken();

      const response = await authApi.getCurrentUser(active.controller.signal);

      assertCurrent(active);

      await loadCsrfToken(active);

      assertCurrent(active);

      updateState({
        status: "authenticated",
        user: response.data.user,
      });
    } catch (error) {
      if (isCurrent(active)) {
        await transitionTo(
          active,
          isSessionExpired(error) ? "unauthenticated" : "unavailable",
        );
      }

      throw error;
    } finally {
      finishOperation(active);
    }
  }, [
    assertCurrent,
    beginOperation,
    finishOperation,
    isCurrent,
    loadCsrfToken,
    transitionTo,
    updateState,
  ]);

  const invalidateSession = useCallback(async () => {
    const previous = activeRef.current;

    previous?.controller.abort();

    activeRef.current = null;

    const active = beginOperation("restore");

    try {
      await transitionTo(active, "unauthenticated");
    } finally {
      finishOperation(active);
    }
  }, [beginOperation, finishOperation, transitionTo]);

  useEffect(() => {
    mountedRef.current = true;

    let disposed = false;

    queueMicrotask(() => {
      if (!disposed && mountedRef.current) {
        void restoreSession().catch(() => undefined);
      }
    });

    const handleOnline = () => {
      if (
        activeRef.current === null &&
        ["unavailable", "authenticated"].includes(stateRef.current.status)
      ) {
        void restoreSession().catch(() => undefined);
      }
    };

    window.addEventListener("online", handleOnline);

    return () => {
      disposed = true;
      mountedRef.current = false;

      advanceSessionGeneration();

      activeRef.current?.controller.abort();
      activeRef.current = null;

      clearCsrfToken();

      window.removeEventListener("online", handleOnline);
    };
  }, [restoreSession]);

  useEffect(() => {
    return subscribeToSessionFailures((error) => {
      if (!mountedRef.current || stateRef.current.status !== "authenticated") {
        return;
      }

      if (isSessionExpired(error)) {
        void invalidateSession().catch(() => undefined);
        return;
      }

      if (isCsrfInvalid(error) && activeRef.current === null) {
        void refreshCsrfToken().catch(() => undefined);
      }
    });
  }, [invalidateSession, refreshCsrfToken]);

  return (
    <AuthContext.Provider
      value={{
        state,
        operation,
        restoreSession,
        login,
        logout,
        changePassword,
        refreshCsrfToken,
        invalidateSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
