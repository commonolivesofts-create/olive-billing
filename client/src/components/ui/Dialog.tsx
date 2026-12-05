import { useEffect, useId, useRef, type ReactNode } from "react";

export interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  size?: "sm" | "md" | "lg" | "xl";
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  busy?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
} as const;

export default function Dialog({
  open,
  title,
  description,
  children,
  footer,
  onClose,
  size = "md",
  closeOnEscape = true,
  closeOnBackdrop = false,
  busy = false,
  className = "",
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (!dialog.open) {
      dialog.showModal();
    }

    titleRef.current?.focus({
      preventScroll: true,
    });

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      if (previousFocus?.isConnected) {
        previousFocus.focus({
          preventScroll: true,
        });
      }
    };
  }, [open]);

  function requestClose() {
    if (!busy) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-modal="true"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();

        if (closeOnEscape) {
          requestClose();
        }
      }}
      onClick={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          requestClose();
        }
      }}
      className={[
        "fixed inset-0 m-auto",
        "w-[calc(100%-2rem)]",
        "max-h-[calc(100dvh-2rem)]",
        SIZE_CLASSES[size],
        "overflow-hidden border border-border",
        "rounded-dialog bg-surface text-ink",
        "shadow-dialog backdrop:bg-ink/50",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] min-w-0 flex-col">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
          <div className="min-w-0">
            <h2
              ref={titleRef}
              id={titleId}
              tabIndex={-1}
              className="ui-section-title wrap-break-word"
            >
              {title}
            </h2>

            {description && (
              <p id={descriptionId} className="mt-1 text-label text-muted">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            aria-label="Close dialog"
            disabled={busy}
            onClick={requestClose}
            className={[
              "flex size-control-sm shrink-0",
              "items-center justify-center",
              "rounded-control text-muted",
              "hover:bg-canvas hover:text-ink",
              "disabled:opacity-50",
              "max-md:size-touch-target",
            ].join(" ")}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-5">
          {children}
        </div>

        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-canvas px-4 py-3 md:px-5">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
