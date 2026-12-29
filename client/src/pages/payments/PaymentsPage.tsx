import { useState } from "react";
import { Link, useParams } from "react-router";
import PageHeader from "../../components/common/PageHeader";
import Breadcrumb from "../../components/common/Breadcrumb";
import Button from "../../components/ui/Button";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import SearchInput from "../../components/ui/SearchInput";
import Select from "../../components/ui/Select";
import { getSafeErrorMessage } from "../../api/errors";
import type { InvoiceSummary } from "../../api/invoices.schemas";
import { useInvoiceListQuery } from "../../hooks/invoices/useInvoiceList";
import { useInvoiceDetailQuery } from "../../hooks/useInvoices";
import { useReportCustomers } from "../../hooks/useReports";
import useDebounce from "../../hooks/useDebounce";
import SettlementSection from "../invoices/SettlementSection";

const columns: DataTableColumn<InvoiceSummary>[] = [
  { key: "invoice", header: "Invoice", render: row => row.invoiceNo ?? row.id },
  { key: "customer", header: "Customer", render: row => row.customerName },
  { key: "date", header: "Invoice date", render: row => row.invoiceDate },
  { key: "received", header: "Receipts", align: "right", render: row => `${row.currency} ${row.receivedTotal}` },
  { key: "tds", header: "TDS", align: "right", render: row => `${row.currency} ${row.tdsTotal}` },
  { key: "balance", header: "Outstanding", align: "right", render: row => row.balance === null ? "—" : `${row.currency} ${row.balance}` },
  { key: "status", header: "Settlement", render: row => `${row.paymentStatus === "PAID" ? "Settled" : row.paymentStatus}${row.overdue ? " · Overdue" : ""}` },
];

function PaymentInvoiceList() {
  const [customerId, setCustomerId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | "UNPAID" | "PARTIAL" | "PAID">("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const debounced = useDebounce(search, 300);
  const customers = useReportCustomers();
  const invoices = useInvoiceListQuery({ page, limit, status: "ISSUED", search: debounced.trim(), ...(customerId ? { customerId } : {}), ...(status ? { paymentStatus: status } : {}) });
  const busy = invoices.isFetching || search !== debounced;
  return <>
    <PageHeader title="Payments" description="Select an issued invoice to view receipt history, record payments or reverse receipts." />
    <section className="ui-panel p-4 mb-4 grid gap-3 sm:grid-cols-3" aria-label="Payment filters">
      <label>Customer<Select value={customerId} placeholder="All customers" options={(customers.data ?? []).map(c => ({ value: c.id, label: c.name }))} onChange={e => { setCustomerId(e.target.value); setPage(1); }} /></label>
      <SearchInput label="Search invoices" placeholder="Invoice or customer" value={search} onChange={v => { setSearch(v); setPage(1); }} />
      <label>Settlement status<Select value={status} placeholder="All statuses" options={[{value:"UNPAID",label:"Unpaid"},{value:"PARTIAL",label:"Partial"},{value:"PAID",label:"Settled"}]} onChange={e => { const v = e.target.value; if (v === "" || v === "UNPAID" || v === "PARTIAL" || v === "PAID") { setStatus(v); setPage(1); } }} /></label>
      {customers.isError && <p role="alert">Customer options unavailable. <Button onClick={() => void customers.refetch()}>Retry customers</Button></p>}
    </section>
    {invoices.isPending ? <LoadingState title="Loading payment invoices..." /> : invoices.isError ? <ErrorState title="Unable to load payment invoices" description={getSafeErrorMessage(invoices.error)} onRetry={() => void invoices.refetch()} retrying={invoices.isFetching} /> : <>
      <DataTable ariaLabel="Payment invoices" columns={columns} rows={invoices.data?.data ?? []} getRowKey={row => row.id} emptyMessage="No issued invoices found." renderRowActions={row => busy ? <span>Refreshing…</span> : <Link className="ui-button ui-button-secondary" to={`/payments/${encodeURIComponent(row.id)}`}>Manage payments</Link>} />
      <Pagination page={page} pageSize={limit} totalRecords={invoices.data?.pagination?.totalRecords ?? 0} disabled={busy} onPageChange={setPage} onPageSizeChange={size => { setLimit(size); setPage(1); }} />
    </>}
  </>;
}

function PaymentInvoiceDetail({ id }: { id: string }) {
  const query = useInvoiceDetailQuery(id);
  const invoice = query.data?.data;
  return <>
    <Breadcrumb items={[{label:"Payments",path:"/payments"},{label:"Invoice payments"}]} />
    <PageHeader title="Invoice payments" description={invoice ? `${invoice.invoiceNo ?? invoice.id} · ${invoice.customerName} · ${invoice.currency}` : undefined} actions={<Link className="ui-button ui-button-secondary" to="/payments">Back to payments</Link>} />
    {query.isPending ? <LoadingState title="Loading invoice..." /> : query.isError ? <ErrorState title="Unable to load invoice" description={getSafeErrorMessage(query.error)} onRetry={() => void query.refetch()} retrying={query.isFetching} /> : invoice?.status !== "ISSUED" ? <p role="alert">Payments are available only for issued invoices.</p> : <>
      <Link className="text-primary underline" to={`/invoices/${encodeURIComponent(id)}`}>View invoice details</Link>
      <SettlementSection key={id} invoice={invoice} />
    </>}
  </>;
}

export default function PaymentsPage() {
  const { id } = useParams();
  return <div className="min-h-screen">{id ? <PaymentInvoiceDetail key={id} id={id} /> : <PaymentInvoiceList />}</div>;
}
