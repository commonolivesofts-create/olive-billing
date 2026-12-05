import Button from "./Button";

interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  retrying?: boolean;
  disabled?: boolean;
  className?: string;
}

export default function ErrorState({
  title = "Unable to load content",
  description = "Something went wrong. Please try again.",
  retryLabel = "Try again",
  onRetry,
  retrying = false,
  disabled = false,
  className = "",
}: ErrorStateProps) {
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
        className="flex size-12 items-center justify-center rounded-panel bg-error/10 text-error"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v6M12 16h.01" />
        </svg>
      </div>

      <div role="alert" className="max-w-md">
        <h3 className="ui-section-title text-error">{title}</h3>

        <p className="mt-1 wrap-break-word text-label text-ink">
          {description}
        </p>
      </div>

      {onRetry && (
        <Button
          variant="secondary"
          onClick={onRetry}
          loading={retrying}
          loadingText="Retrying..."
          disabled={disabled || retrying}
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
