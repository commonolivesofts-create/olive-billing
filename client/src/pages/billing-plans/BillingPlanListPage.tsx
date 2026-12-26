import { useState } from "react";
import { Link } from "react-router";
import { ROUTE_PATHS } from "../../app/routePaths";

import type { z } from "zod";
import {
  BILLING_PLAN_STATUSES,
  billingPlanSummarySchema,
} from "../../api/billingPlans.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import SearchInput from "../../components/ui/SearchInput";
import Select from "../../components/ui/Select";
import {
  useBillingPlanListQuery,
  useUpcomingBillingPlansQuery,
} from "../../hooks/useBillingPlans";
import useDebounce from "../../hooks/useDebounce";

type BillingPlanSummary = z.infer<typeof billingPlanSummarySchema>;
type View = "all" | "upcoming";
type Status = "all" | (typeof BILLING_PLAN_STATUSES)[number];

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...BILLING_PLAN_STATUSES.map((value) => ({
    value,
    label: value.charAt(0) + value.slice(1).toLowerCase(),
  })),
];

const columns: DataTableColumn<BillingPlanSummary>[] = [
  {
    key: "name",
    header: "Plan",
    render: (row) => (
      <Link
        className="text-primary underline"
        to={`/billing-plans/${encodeURIComponent(row.id)}`}
      >
        {row.name}
      </Link>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    render: (row) => row.customerName ?? `Customer #${row.customerId}`,
  },
  {
    key: "frequency",
    header: "Frequency",
    render: (row) =>
      row.frequency.charAt(0) + row.frequency.slice(1).toLowerCase(),
  },
  { key: "timing", header: "Billing", render: (row) => row.billingTiming },
  {
    key: "nextBillDate",
    header: "Next bill date",
    render: (row) => row.nextBillDate ?? "-",
  },
  { key: "status", header: "Status", render: (row) => row.status },
  {
    key: "review",
    header: "Cycle",
    render: (row) =>
      row.nextCycleFailed
        ? "Needs review"
        : row.nextPeriodPartial
          ? "Partial period"
          : "-",
  },
];

export default function BillingPlanListPage() {
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const invalidRange = Boolean(dueFrom && dueTo && dueFrom > dueTo);
  const dueFilters = invalidRange ? {} : { dueFrom: dueFrom || undefined, dueTo: dueTo || undefined };
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const debouncedSearch = useDebounce(search, 300);
  const params = {
    ...dueFilters,
    page,
    limit: pageSize,
    search: debouncedSearch.trim(),
    ...(view === "all" ? { status } : {}),
  };

  // Hooks must be called unconditionally; only the active view is enabled via
  // their query options in the hook layer. Both hooks can cache independently.
  const allPlans = useBillingPlanListQuery(params, view === "all" && !invalidRange);
  const upcomingPlans = useUpcomingBillingPlansQuery(
    {
      ...dueFilters,
      page,
      limit: pageSize,
      search: debouncedSearch.trim(),
    },
    view === "upcoming" && !invalidRange,
  );
  const query = view === "all" ? allPlans : upcomingPlans;
  const rows = query.data?.data ?? [];
  const totalRecords = query.data?.pagination.totalRecords ?? 0;

  function switchView(next: View) {
    setView(next);
    setPage(1);
  }

  return (
    <div className="min-h-screen">
      <Breadcrumb
        items={[{ label: "Billing Plans" }, { label: "Plan List" }]}
      />
      <PageHeader
        title="Billing Plans"
        description="Review recurring billing plans and upcoming billing dates."
      />

      <div className="mb-4 flex justify-end">
        <Link
          to={ROUTE_PATHS.CREATE_BILLING_PLAN}
          className="ui-button ui-button-primary"
        >
          Create Billing Plan
        </Link>
      </div>
      <section
        className="ui-panel mb-4 overflow-hidden"
        aria-label="Billing plan views"
      >
        <nav
          className="flex gap-1 overflow-x-auto px-3"
          aria-label="Billing plan navigation"
        >
          {(
            [
              { value: "all", label: "All Plans" },
              { value: "upcoming", label: "Upcoming Billing" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                "min-h-11 shrink-0 border-b-2 px-3 text-label font-medium " +
                (view === option.value
                  ? "border-primary text-primary"
                  : "border-transparent text-ink")
              }
              aria-current={view === option.value ? "page" : undefined}
              onClick={() => switchView(option.value)}
            >
              {option.label}
            </button>
          ))}
        </nav>
      </section>

      <section
        className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        aria-label="Billing plan filters"
      >
        <div className="w-full sm:max-w-sm">
          <SearchInput
            label="Search billing plans"
            placeholder="Search billing plans..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>
        <label className="text-label font-medium">Due from
          <input className="ui-input mt-1 block" type="date" value={dueFrom} onChange={event => { setDueFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="text-label font-medium">Due to
          <input className="ui-input mt-1 block" type="date" value={dueTo} onChange={event => { setDueTo(event.target.value); setPage(1); }} />
        </label>
        <button type="button" className="ui-button ui-button-secondary" onClick={() => { setDueFrom(""); setDueTo(""); setPage(1); }}>Clear due dates</button>
        {view === "all" && (
          <label className="text-label font-medium">
            Status
            <Select
              className="mt-1"
              value={status}
              options={STATUS_OPTIONS}
              onChange={(event) => {
                setStatus(event.target.value as Status);
                setPage(1);
              }}
            />
          </label>
        )}
      </section>

      {view === "upcoming" && (
        <p className="mb-4 text-label text-ink">
          Active plans due by the current business date, unless a different due
          date is requested.
        </p>
      )}

      {invalidRange ? <p role="alert" className="text-error">Due from must not be after due to.</p> : query.isPending ? (
        <LoadingState title="Loading billing plans..." />
      ) : query.isError ? (
        <ErrorState
          title="Unable to load billing plans"
          description={getSafeErrorMessage(query.error)}
          onRetry={() => {
            void query.refetch();
          }}
          retrying={query.isFetching}
        />
      ) : (
        <>
          <DataTable
            ariaLabel={
              view === "all" ? "Billing plans list" : "Upcoming billing plans"
            }
            columns={columns}
            rows={rows}
            getRowKey={(row) => row.id}
            emptyMessage={
              view === "all"
                ? "No billing plans found."
                : "No upcoming billing plans found."
            }
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            totalRecords={totalRecords}
            disabled={query.isFetching}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}
    </div>
  );
}
