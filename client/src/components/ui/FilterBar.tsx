import type { ReactNode } from "react";
import Button from "./Button";

export interface FilterBarProps {
  children: ReactNode;
  search?: ReactNode;
  actions?: ReactNode;
  onApply: () => void;
  onReset: () => void;
  activeFilterCount?: number;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}

export default function FilterBar({
  children,
  search,
  actions,
  onApply,
  onReset,
  activeFilterCount = 0,
  disabled = false,
  loading = false,
  className = "",
}: FilterBarProps) {
  const isDisabled = disabled || loading;

  const filterCount = Number.isFinite(activeFilterCount)
    ? Math.max(0, Math.trunc(activeFilterCount))
    : 0;

  return (
    <section
      aria-label="Search and filters"
      aria-busy={loading}
      className={["ui-panel min-w-0 p-3", "md:p-4", className]
        .filter(Boolean)
        .join(" ")}
    >
      {(search || actions) && (
        <div
          className={[
            "mb-3 flex flex-col gap-3",
            "border-b border-border pb-3",
            "md:flex-row md:items-center",
            "md:justify-between",
          ].join(" ")}
        >
          {search && <div className="w-full min-w-0 md:max-w-sm">{search}</div>}

          {actions && (
            <div className="flex flex-wrap items-center gap-2 md:ml-auto">
              {actions}
            </div>
          )}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="ui-section-title">Filters</h2>

        {filterCount > 0 && (
          <span
            role="status"
            className={[
              "rounded-control bg-canvas",
              "px-2 py-1 text-support",
              "font-medium text-primary",
            ].join(" ")}
          >
            {filterCount} active
          </span>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (!isDisabled) {
            onApply();
          }
        }}
      >
        <fieldset disabled={isDisabled} className="min-w-0 border-0 p-0">
          <legend className="sr-only">Filter options</legend>

          <div
            className={[
              "grid min-w-0 grid-cols-1 gap-3",
              "sm:grid-cols-2",
              "lg:grid-cols-3",
              "xl:grid-cols-4",
            ].join(" ")}
          >
            {children}
          </div>
        </fieldset>

        <div
          className={[
            "mt-4 flex flex-wrap items-center",
            "justify-end gap-2",
          ].join(" ")}
        >
          <Button
            type="button"
            variant="secondary"
            disabled={isDisabled}
            onClick={onReset}
          >
            Reset
          </Button>

          <Button
            type="submit"
            variant="primary"
            disabled={isDisabled}
            loading={loading}
            loadingText="Applying..."
          >
            Apply Filters
          </Button>
        </div>
      </form>
    </section>
  );
}
