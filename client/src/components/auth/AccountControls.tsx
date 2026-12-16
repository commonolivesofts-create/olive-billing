import { useRef, useState } from "react";
import { Link } from "react-router";

import { getSafeErrorMessage } from "../../api/errors";
import { ROUTE_PATHS } from "../../app/routePaths";
import { useAuth } from "../../auth/useAuth";

export default function AccountControls() {
  const { state, operation, logout } = useAuth();

  const submissionLock = useRef(false);

  const [error, setError] = useState<string | null>(null);

  if (state.status !== "authenticated") {
    return null;
  }

  const busy = operation !== null;

  async function handleLogout() {
    if (submissionLock.current || busy) {
      return;
    }

    submissionLock.current = true;
    setError(null);

    try {
      await logout();
    } catch (failure) {
      setError(getSafeErrorMessage(failure));
    } finally {
      submissionLock.current = false;
    }
  }

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span
          className="max-w-48 truncate text-label font-medium"
          title={state.user.name}
        >
          {state.user.name}
        </span>

        {!busy && (
          <Link
            to={ROUTE_PATHS.CHANGE_PASSWORD}
            className="inline-flex min-h-touch-target items-center rounded-control px-2 text-label text-surface hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Change password
          </Link>
        )}

        <button
          type="button"
          disabled={busy}
          aria-busy={operation === "logout"}
          onClick={() => {
            void handleLogout();
          }}
          className="inline-flex min-h-touch-target items-center justify-center rounded-control border border-white/40 px-3 text-label font-medium text-surface hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70"
        >
          {operation === "logout" ? "Signing out..." : "Sign out"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-1 max-w-sm break-words text-support text-surface"
        >
          {error}
        </p>
      )}
    </div>
  );
}
