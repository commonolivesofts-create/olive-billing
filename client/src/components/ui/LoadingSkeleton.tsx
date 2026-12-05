interface LoadingSkeletonProps {
  variant?: "text" | "form" | "table";
  rows?: number;
  columns?: number;
  label?: string;
  className?: string;
}

function safeCount(value: number, fallback: number, maximum: number): number {
  return Number.isFinite(value)
    ? Math.min(maximum, Math.max(1, Math.trunc(value)))
    : fallback;
}

export default function LoadingSkeleton({
  variant = "text",
  rows = 5,
  columns = 4,
  label = "Loading content",
  className = "",
}: LoadingSkeletonProps) {
  const rowCount = safeCount(rows, 5, 20);
  const columnCount = safeCount(columns, 4, 12);

  const blockClass = "rounded-control bg-border motion-safe:animate-pulse";

  return (
    <div
      role="status"
      aria-live="polite"
      className={["min-w-0", className].filter(Boolean).join(" ")}
    >
      <span className="sr-only">{label}</span>

      <div aria-hidden="true">
        {variant === "text" && (
          <div className="space-y-3">
            {Array.from({ length: rowCount }, (_, index) => (
              <div
                key={index}
                className={[
                  "h-3",
                  index === rowCount - 1 ? "w-2/3" : "w-full",
                  blockClass,
                ].join(" ")}
              />
            ))}
          </div>
        )}

        {variant === "form" && (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: rowCount }, (_, index) => (
              <div key={index} className="space-y-2">
                <div className={`h-3 w-24 ${blockClass}`} />
                <div className={`h-control w-full ${blockClass}`} />
              </div>
            ))}
          </div>
        )}

        {variant === "table" && (
          <div className="ui-panel overflow-x-auto">
            <div
              className="grid gap-3 border-b border-border bg-canvas p-3"
              style={{
                gridTemplateColumns: `repeat(${columnCount}, minmax(80px, 1fr))`,
              }}
            >
              {Array.from({ length: columnCount }, (_, index) => (
                <div key={index} className={`h-3 w-3/4 ${blockClass}`} />
              ))}
            </div>

            {Array.from({ length: rowCount }, (_, rowIndex) => (
              <div
                key={rowIndex}
                className="grid gap-3 border-b border-border p-3 last:border-b-0"
                style={{
                  gridTemplateColumns: `repeat(${columnCount}, minmax(80px, 1fr))`,
                }}
              >
                {Array.from({ length: columnCount }, (_, columnIndex) => (
                  <div
                    key={columnIndex}
                    className={`h-4 w-full ${blockClass}`}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
