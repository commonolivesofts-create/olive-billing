import { useRef, useState } from "react";

import Dialog from "./Dialog";
import Button from "./Button";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  loading?: boolean;
  loadingText?: string;
  errorMessage?: string;
}

export default function ConfirmDialog({
  open,
  title,
  message,
  onConfirm,
  onClose,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading = false,
  loadingText = "Processing...",
  errorMessage = "Unable to complete the action. Please try again.",
}: ConfirmDialogProps) {
  const confirmationLock = useRef(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = loading || isProcessing;
  const destructive = variant === "destructive";

  const [previousOpen, setPreviousOpen] = useState(open);

  if (previousOpen !== open) {
    setPreviousOpen(open);

    if (!open) {
      setError(null);
    }
  }

  async function handleConfirm() {
    if (!open || loading || confirmationLock.current) {
      return;
    }

    confirmationLock.current = true;
    setIsProcessing(true);
    setError(null);

    try {
      await onConfirm();
      onClose();
    } catch {
      setError(errorMessage);
    } finally {
      confirmationLock.current = false;
      setIsProcessing(false);
    }
  }

  function handleClose() {
    if (!loading && !confirmationLock.current) {
      onClose();
    }
  }

  return (
    <Dialog
      open={open}
      title={title}
      onClose={handleClose}
      size="sm"
      busy={busy}
      closeOnEscape
      closeOnBackdrop={false}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={handleClose}
          >
            {cancelLabel}
          </Button>

          <Button
            type="button"
            variant="primary"
            loading={busy}
            loadingText={loadingText}
            disabled={busy}
            onClick={() => {
              void handleConfirm();
            }}
            className={
              destructive
                ? [
                    "bg-error! border-error!",
                    "text-white!",
                    "hover:bg-error/90!",
                    "disabled:bg-canvas!",
                    "disabled:text-ink!",
                    "disabled:border-muted!",
                  ].join(" ")
                : ""
            }
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className={[
            "flex size-10 shrink-0",
            "items-center justify-center",
            "rounded-full",
            destructive
              ? "bg-error/10 text-error"
              : "bg-primary/10 text-primary",
          ].join(" ")}
        >
          {destructive ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.3 3.9 2.6 17.3A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.7L13.7 3.9a2 2 0 0 0-3.4 0Z" />
              <path d="M12 9v4" />
              <path d="M12 16h.01" />
            </svg>
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5" />
              <path d="M12 8h.01" />
            </svg>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-wrap wrap-break-word text-input leading-relaxed text-ink">
            {message}
          </p>

          {error && (
            <p role="alert" className="ui-field-error mt-3">
              {error}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
