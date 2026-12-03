import type { Key, ReactNode } from "react";

export type SortDirection = "asc" | "desc";

export interface TableSort {
  key: string;
  direction: SortDirection;
}

export interface DataTableColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  width?: string;
  className?: string;
}

export interface DataTableProps<TRow> {
  columns: readonly DataTableColumn<TRow>[];
  rows: readonly TRow[];
  getRowKey: (row: TRow) => Key;
  sort?: TableSort;
  onSortChange?: (sort: TableSort) => void;
  renderRowActions?: (row: TRow) => ReactNode;
  emptyMessage?: string;
  ariaLabel: string;
  className?: string;
}

function getAlignment(align: DataTableColumn<unknown>["align"]): string {
  switch (align) {
    case "right":
      return "text-right tabular-nums";
    case "center":
      return "text-center";
    default:
      return "text-left";
  }
}

export default function DataTable<TRow>({
  columns,
  rows,
  getRowKey,
  sort,
  onSortChange,
  renderRowActions,
  emptyMessage = "No records found.",
  ariaLabel,
  className = "",
}: DataTableProps<TRow>) {
  const columnCount = columns.length + (renderRowActions ? 1 : 0);

  function handleSort(key: string) {
    const direction: SortDirection =
      sort?.key === key && sort.direction === "asc" ? "desc" : "asc";

    onSortChange?.({ key, direction });
  }

  return (
    <div
      className={["ui-panel min-w-0 overflow-hidden", className]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        className="overflow-x-auto"
        role="region"
        aria-label={`${ariaLabel} scroll area`}
        tabIndex={0}
      >
        <table
          aria-label={ariaLabel}
          className="w-full border-collapse text-label"
        >
          <thead className="bg-canvas">
            <tr>
              {columns.map((column) => {
                const isSortable = column.sortable && Boolean(onSortChange);

                const isActive = sort?.key === column.key;

                const ariaSort = isActive
                  ? sort.direction === "asc"
                    ? "ascending"
                    : "descending"
                  : "none";

                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={isSortable ? ariaSort : undefined}
                    style={{ width: column.width }}
                    className={[
                      "h-table-row border-b border-border",
                      "px-3 py-2 font-semibold text-ink",
                      "whitespace-nowrap",
                      getAlignment(column.align),
                    ].join(" ")}
                  >
                    {isSortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column.key)}
                        className={[
                          "inline-flex min-h-control-sm",
                          "items-center gap-2 rounded-control",
                          "hover:text-primary",
                          "max-md:min-h-touch-target",
                        ].join(" ")}
                      >
                        <span>{column.header}</span>

                        <span
                          aria-hidden="true"
                          className={isActive ? "text-primary" : "text-muted"}
                        >
                          {isActive
                            ? sort.direction === "asc"
                              ? "↑"
                              : "↓"
                            : "↕"}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}

              {renderRowActions && (
                <th
                  scope="col"
                  className={[
                    "h-table-row border-b border-border",
                    "px-3 py-2 text-right font-semibold",
                    "whitespace-nowrap text-ink",
                  ].join(" ")}
                >
                  Actions
                </th>
              )}
            </tr>
          </thead>

          <tbody className="bg-surface">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(columnCount, 1)}
                  className="px-4 py-8 text-center text-muted"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={getRowKey(row)}
                  className={[
                    "border-b border-border last:border-b-0",
                    "hover:bg-canvas focus-within:bg-canvas",
                  ].join(" ")}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={[
                        "h-table-row px-3 py-2",
                        "align-middle text-ink",
                        getAlignment(column.align),
                        column.className,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {column.render(row)}
                    </td>
                  ))}

                  {renderRowActions && (
                    <td className="h-table-row px-3 py-2">
                      <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                        {renderRowActions(row)}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
