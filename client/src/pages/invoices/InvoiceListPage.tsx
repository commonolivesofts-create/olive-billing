import { useState } from "react";
import { useNavigate } from "react-router";

import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import SearchInput from "../../components/ui/SearchInput";
import Input from "../../components/ui/Input";
import { useReportCustomers } from "../../hooks/useReports";
import Select from "../../components/ui/Select";
import {
  INVOICE_STATUSES,
  INVOICE_PAYMENT_STATUSES,
  type InvoicePaymentStatus,
  type InvoiceStatus,
  type InvoiceSummary,
} from "../../api/invoices.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import { useInvoiceListQuery } from "../../hooks/invoices/useInvoiceList";
import useDebounce from "../../hooks/useDebounce";
import { INVOICE_STATUS_LABELS } from "./invoiceFormHelpers";

type StatusFilter = "ALL" | InvoiceStatus;

const STATUS_FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] =
  [
    { value: "ALL", label: "All" },
    ...INVOICE_STATUSES.map((status) => ({
      value: status,
      label: INVOICE_STATUS_LABELS[status] ?? status,
    })),
  ];

export default function InvoiceListPage() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [paymentStatus, setPaymentStatus] = useState<InvoicePaymentStatus | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [customerId, setCustomerId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [financialYear, setFinancialYear] = useState("");
  const customers = useReportCustomers();
  const validFilters = (!dateFrom || !dateTo || dateFrom <= dateTo) && (!financialYear || /^\d{4}-\d{2}$/.test(financialYear));
  const debouncedSearch = useDebounce(search, 300);

  const { data, isPending, isError, isFetching, error, refetch } =
    useInvoiceListQuery({
      ...(customerId ? {customerId} : {}),
      ...(dateFrom ? {dateFrom} : {}),
      ...(dateTo ? {dateTo} : {}),
      ...(financialYear ? {financialYear} : {}),
      page,
      limit: pageSize,
      search: debouncedSearch.trim(),
      ...(paymentStatus === "ALL" ? {} : { paymentStatus }),
      ...(status === "ALL" ? {} : { status }),
    }, validFilters);

  const rows: InvoiceSummary[] = data?.data ?? [];
  const totalRecords = data?.pagination?.totalRecords ?? 0;
  const busy = isFetching;

  const columns: DataTableColumn<InvoiceSummary>[] = [
    {
      key: "invoiceNo",
      header: "Invoice #",
      render: (row) => row.invoiceNo ?? "Draft",
    },
    {
      key: "invoiceDate",
      header: "Date",
      render: (row) => row.invoiceDate,
    },
    {
      key: "customerName",
      header: "Customer",
      render: (row) => row.customerName,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => INVOICE_STATUS_LABELS[row.status] ?? row.status,
    },
    {
      key: "grandTotal",
      header: "Total",
      align: "right",
      render: (row) => row.totals.grandTotal,
    },
    { key: "balance", header: "Outstanding", align: "right", render: row => row.balance ?? "—" },
    { key: "paymentStatus", header: "Settlement", render: row => `${row.paymentStatus === "PAID" ? "Settled" : row.paymentStatus}${row.overdue ? " · Overdue" : ""}` },
  ];

  return (
    <div className="min-h-screen">
      <Breadcrumb items={[{ label: "Invoices" }, { label: "Invoice List" }]} />

      <PageHeader
        title="Invoices"
        description="Manage your invoices"
        actions={
          <Button onClick={() => navigate("/invoices/new")} disabled={busy}>
            Create Invoice
          </Button>
        }
      />

      <section
        className="ui-panel mb-4 overflow-hidden"
        aria-label="Invoices status tabs"
      >
        <nav
          className="flex gap-1 overflow-x-auto px-3"
          aria-label="Invoices navigation"
        >
          {STATUS_FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                "min-h-11 shrink-0 border-b-2 px-3 text-label font-medium " +
                (status === option.value
                  ? "border-primary text-primary"
                  : "border-transparent text-ink")
              }
              onClick={() => {
                setStatus(option.value);
                setPage(1);
              }}
              aria-current={status === option.value ? "page" : undefined}
            >
              {option.label}
            </button>
          ))}
        </nav>
      </section>

      <section
        className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        aria-label="Invoice filters"
      >
        <div className="w-full sm:max-w-sm">
          <SearchInput
            label="Search invoices"
            placeholder="Search invoices..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>

        <label className="text-label font-medium">
          Status
          <Select
            className="mt-1"
            value={status}
            options={STATUS_FILTER_OPTIONS}
            onChange={(event) => {
              setStatus(event.target.value as StatusFilter);
              setPage(1);
            }}
          />
        </label>
      </section>

      <label className="block mb-4">Payment status<Select value={paymentStatus} options={[{value:"ALL",label:"All"},...INVOICE_PAYMENT_STATUSES.map(v=>({value:v,label:v}))]} onChange={e=>{setPaymentStatus(e.target.value as InvoicePaymentStatus | "ALL");setPage(1);}} /></label>

      <section className="grid gap-3 mb-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Additional invoice filters">
        <label>Customer<Select value={customerId} placeholder="All customers" options={(customers.data??[]).map(c=>({value:c.id,label:c.name}))} onChange={e=>{setCustomerId(e.target.value);setPage(1);}}/></label>
        <label>Date from<Input type="date" className="w-full" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);setPage(1);}}/></label>
        <label>Date to<Input type="date" className="w-full" value={dateTo} onChange={e=>{setDateTo(e.target.value);setPage(1);}}/></label>
        <label>Financial year<Input placeholder="YYYY-YY" className="w-full" value={financialYear} onChange={e=>{setFinancialYear(e.target.value);setPage(1);}}/></label>
        {customers.isError && <p role="alert">Customer options unavailable. <Button variant="secondary" onClick={()=>void customers.refetch()}>Retry customers</Button></p>}
      </section>
      {!validFilters ? <p role="alert">Enter a valid date range and financial year (YYYY-YY).</p> : isPending ? (
        <LoadingState title="Loading invoices..." />
      ) : isError ? (
        <ErrorState
          title="Unable to load invoices"
          description={getSafeErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
          retrying={isFetching}
        />
      ) : (
        <>
          <DataTable
            ariaLabel="Invoices list"
            columns={columns}
            rows={rows}
            getRowKey={(row) => row.id}
            emptyMessage="No invoices found."
            renderRowActions={(row) => (
              <>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => navigate(`/invoices/${row.id}`)}
                >
                  View
                </Button>
                {row.status === "DRAFT" && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => navigate(`/invoices/${row.id}/edit`)}
                  >
                    Edit
                  </Button>
                )}
              </>
            )}
          />

          <Pagination
            page={page}
            pageSize={pageSize}
            totalRecords={totalRecords}
            disabled={busy}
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
