import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../../src/config/queryClient";
import {
  useSystemHealth,
  useSystemReadiness,
} from "../../src/hooks/useSystemHealth";
import Dialog from "../../src/components/ui/Dialog";
import ConfirmDialog from "../../src/components/ui/ConfirmDialog";
import "../../src/index.css";

function FoundationFixture() {
  const [mode, setMode] = useState<"closed" | "dialog" | "busy" | "confirm">(
    "closed",
  );
  const [confirmed, setConfirmed] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const health = useSystemHealth(enabled);
  const readiness = useSystemReadiness(enabled);

  return (
    <main className="ui-page">
      <h1>Foundation browser test fixture</h1>
      <button
        type="button"
        className="ui-button"
        onClick={() => setMode("dialog")}
      >
        Open dialog
      </button>
      <button
        type="button"
        className="ui-button"
        onClick={() => setMode("busy")}
      >
        Open busy dialog
      </button>
      <button
        type="button"
        className="ui-button"
        onClick={() => setMode("confirm")}
      >
        Open confirmation
      </button>
      <p>Confirmed actions: {confirmed}</p>
      <Dialog
        open={mode === "dialog" || mode === "busy"}
        title="Native dialog"
        description="Browser dialog description"
        busy={mode === "busy"}
        closeOnBackdrop
        onClose={() => setMode("closed")}
      >
        <p>Dialog content</p>
      </Dialog>
      <ConfirmDialog
        open={mode === "confirm"}
        title="Native confirmation"
        message="Confirm the test action?"
        onConfirm={() => setConfirmed((value) => value + 1)}
        onClose={() => setMode("closed")}
      />
      <button
        type="button"
        className="ui-button"
        onClick={() => setEnabled(true)}
      >
        Load live system status
      </button>
      <button
        type="button"
        className="ui-button"
        disabled={!enabled}
        onClick={() => {
          void health.refetch();
          void readiness.refetch();
        }}
      >
        Refresh live system status
      </button>
      <section aria-label="Live health">
        <p>State: {health.status}</p>
        <p>Data: {health.data?.data.status ?? "none"}</p>
        <p>HTTP: {health.data?.status ?? "none"}</p>
        <p>Request ID: {health.data?.requestId ?? "none"}</p>
        {health.isError && <p role="alert">{health.error.message}</p>}
      </section>
      <section aria-label="Live readiness">
        <p>State: {readiness.status}</p>
        <p>Data: {readiness.data?.data.status ?? "none"}</p>
        <p>HTTP: {readiness.data?.status ?? "none"}</p>
        <p>Request ID: {readiness.data?.requestId ?? "none"}</p>
        {readiness.isError && <p role="alert">{readiness.error.message}</p>}
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing test fixture root");
createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <FoundationFixture />
  </QueryClientProvider>,
);
