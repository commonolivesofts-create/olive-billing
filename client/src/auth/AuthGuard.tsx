import type { ReactNode } from "react";

import { Navigate } from "react-router";

import { ROUTE_PATHS } from "../app/routePaths";

import AuthScreen from "../components/auth/AuthScreen";
import LoadingState from "../components/ui/LoadingState";
import ErrorState from "../components/ui/ErrorState";

import { useAuth } from "./useAuth";

interface AuthGuardProps {
  children: ReactNode;
  access: "protected" | "guest";
}

export default function AuthGuard({ children, access }: AuthGuardProps) {
  const { state, operation, restoreSession } = useAuth();

  if (state.status === "initializing") {
    return (
      <AuthScreen title="Checking session">
        <LoadingState
          title="Verifying your session..."
          description="Please wait."
          variant="section"
        />
      </AuthScreen>
    );
  }

  if (state.status === "unavailable") {
    return (
      <AuthScreen title="Connection unavailable">
        <ErrorState
          title="Unable to verify your session"
          description="Your session could not be verified. Check your connection and try again."
          retryLabel="Retry connection"
          retrying={operation === "restore"}
          disabled={operation !== null}
          onRetry={() => {
            void restoreSession().catch(() => undefined);
          }}
        />
      </AuthScreen>
    );
  }

  if (access === "protected" && state.status === "unauthenticated") {
    return <Navigate to={ROUTE_PATHS.LOGIN} replace />;
  }

  if (access === "guest" && state.status === "authenticated") {
    return <Navigate to={ROUTE_PATHS.HOME} replace />;
  }

  return <>{children}</>;
}
