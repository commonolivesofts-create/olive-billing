import Button from "./Button";

interface EmptyStateProps {
  title?: string;
  description?: string;
  variant?: "records" | "search";
  actionLabel?: string;
  onAction?: () => void;
  disabled?: boolean;
  className?: string;
}

export default function EmptyState({
  title,
  description,
  variant = "records",
  actionLabel,
  onAction,
  disabled = false,
  className = "",
}: EmptyStateProps) {
  const isSearch = variant === "search";

  return (
    <div
      className={[
        "flex min-h-40 min-w-0 flex-col",
        "items-center justify-center gap-3",
        "px-4 py-8 text-center",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-panel bg-canvas text-muted"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {isSearch ? (
            <>
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m16 16 5 5" />
            </>
          ) : (
            <>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M3 9h18M8 14h8" />
            </>
          )}
        </svg>
      </div>

      <div role="status" aria-live="polite" className="max-w-md">
        <h3 className="ui-section-title">
          {title ?? (isSearch ? "No matching records" : "No records found")}
        </h3>

        <p className="mt-1 text-label text-muted">
          {description ??
            (isSearch
              ? "Try changing your search or filters."
              : "There are no records to display.")}
        </p>
      </div>

      {actionLabel && onAction && (
        <Button variant="secondary" onClick={onAction} disabled={disabled}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
