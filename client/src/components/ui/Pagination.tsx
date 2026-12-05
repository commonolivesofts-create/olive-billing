import { useId } from "react";
import Button from "./Button";
import Select from "./Select";

export interface PaginationProps {
  page: number;
  pageSize: number;
  totalRecords: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  disabled?: boolean;
  className?: string;
}

const PAGE_SIZE_OPTIONS = [
  { value: "10", label: "10" },
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
] as const;

type PageItem = number | "start-gap" | "end-gap";

function getPageItems(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "end-gap", totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [
      1,
      "start-gap",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [
    1,
    "start-gap",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "end-gap",
    totalPages,
  ];
}

export default function Pagination({
  page,
  pageSize,
  totalRecords,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  className = "",
}: PaginationProps) {
  const pageSizeId = useId();

  const safePageSize = Number.isFinite(pageSize)
    ? Math.min(100, Math.max(1, Math.trunc(pageSize)))
    : 25;

  const safeTotalRecords = Number.isFinite(totalRecords)
    ? Math.max(0, Math.trunc(totalRecords))
    : 0;

  const totalPages = Math.max(1, Math.ceil(safeTotalRecords / safePageSize));

  const currentPage = Number.isFinite(page)
    ? Math.min(totalPages, Math.max(1, Math.trunc(page)))
    : 1;

  const firstRecord =
    safeTotalRecords === 0 ? 0 : (currentPage - 1) * safePageSize + 1;

  const lastRecord = Math.min(currentPage * safePageSize, safeTotalRecords);

  const pageItems = getPageItems(currentPage, totalPages);

  const pageSizeOptions = PAGE_SIZE_OPTIONS.some(
    (option) => Number(option.value) === safePageSize,
  )
    ? PAGE_SIZE_OPTIONS
    : [
        ...PAGE_SIZE_OPTIONS,
        {
          value: String(safePageSize),
          label: String(safePageSize),
        },
      ].sort((a, b) => Number(a.value) - Number(b.value));

  function changePage(nextPage: number) {
    if (
      disabled ||
      nextPage < 1 ||
      nextPage > totalPages ||
      nextPage === currentPage
    ) {
      return;
    }

    onPageChange(nextPage);
  }

  return (
    <nav
      aria-label="Table pagination"
      className={[
        "ui-panel flex min-w-0 flex-col gap-3",
        "px-3 py-3",
        "lg:flex-row lg:flex-wrap lg:items-center",
        "lg:justify-between",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        role="status"
        aria-live="polite"
        className="text-label text-muted tabular-nums"
      >
        Showing{" "}
        <span className="font-medium text-ink">
          {firstRecord}–{lastRecord}
        </span>{" "}
        of <span className="font-medium text-ink">{safeTotalRecords}</span>{" "}
        records
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor={pageSizeId}
            className="whitespace-nowrap text-label text-ink"
          >
            Rows per page
          </label>

          <div className="w-20">
            <Select
              id={pageSizeId}
              value={String(safePageSize)}
              options={pageSizeOptions}
              required
              disabled={disabled}
              onChange={(event) => {
                const nextSize = Number(event.target.value);

                if (
                  Number.isInteger(nextSize) &&
                  nextSize >= 1 &&
                  nextSize <= 100 &&
                  nextSize !== safePageSize
                ) {
                  onPageSizeChange(nextSize);
                }
              }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="secondary"
            disabled={disabled || currentPage === 1}
            onClick={() => changePage(currentPage - 1)}
            aria-label="Go to previous page"
          >
            Previous
          </Button>

          <div className="hidden items-center gap-1 md:flex">
            {pageItems.map((item) => {
              if (typeof item !== "number") {
                return (
                  <span
                    key={item}
                    aria-hidden="true"
                    className="px-2 text-muted"
                  >
                    …
                  </span>
                );
              }

              const isCurrent = item === currentPage;

              return (
                <Button
                  key={item}
                  variant={isCurrent ? "primary" : "secondary"}
                  className="min-w-control px-2!"
                  disabled={disabled}
                  aria-current={isCurrent ? "page" : undefined}
                  aria-label={`Page ${item}`}
                  onClick={() => changePage(item)}
                >
                  {item}
                </Button>
              );
            })}
          </div>

          <span className="px-2 text-label text-ink md:hidden">
            {currentPage} / {totalPages}
          </span>

          <Button
            variant="secondary"
            disabled={disabled || currentPage >= totalPages}
            onClick={() => changePage(currentPage + 1)}
            aria-label="Go to next page"
          >
            Next
          </Button>
        </div>
      </div>
    </nav>
  );
}
