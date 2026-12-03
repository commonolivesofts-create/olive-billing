import Spinner from "./Spinner";

interface LoadingStateProps {
  title?: string;
  description?: string;
  variant?: "inline" | "section" | "page";
  className?: string;
}

const VARIANT_CLASSES = {
  inline: "flex-row items-center gap-2 py-2",
  section: "min-h-40 flex-col items-center justify-center gap-3 p-6",
  page: "min-h-64 flex-col items-center justify-center gap-3 p-6",
} as const;

export default function LoadingState({
  title = "Loading...",
  description,
  variant = "section",
  className = "",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        "flex min-w-0 text-primary",
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Spinner
        size={variant === "inline" ? "sm" : variant === "page" ? "lg" : "md"}
      />

      <div className={variant === "inline" ? "min-w-0" : "min-w-0 text-center"}>
        <p className="text-label font-medium text-ink">{title}</p>

        {description && (
          <p className="mt-1 text-support text-muted">{description}</p>
        )}
      </div>
    </div>
  );
}
