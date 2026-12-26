import { useState } from "react";
import { Link } from "react-router";
import { INVOICE_STATUSES, type InvoiceStatus } from "../../api/invoices.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import { useBillingPlanCyclesQuery } from "../../hooks/useBillingPlans";

export default function BillingPlanCyclesSection({ planId }: { planId: string }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [invoiceStatus, setInvoiceStatus] = useState<InvoiceStatus | "">("");
  const invalidRange = Boolean(periodFrom && periodTo && periodFrom > periodTo);
  const query = useBillingPlanCyclesQuery(planId, {
    page, limit: pageSize, periodFrom: periodFrom || undefined,
    periodTo: periodTo || undefined, invoiceStatus: invoiceStatus || undefined,
  }, !invalidRange);
  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination;

  return (
    <section className="ui-panel mb-4 p-4" aria-label="Generated billing cycles">
      <div className="mb-4">
        <h2 className="ui-section-title">Generated billing cycles</h2>
        <p className="text-label text-muted">Previously generated invoices and failed billing cycles. This section is read-only.</p>
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3" aria-label="Billing cycle filters">
        <label className="text-label">Period from<input className="ui-input block" type="date" value={periodFrom} onChange={event => { setPeriodFrom(event.target.value); setPage(1); }} /></label>
        <label className="text-label">Period to<input className="ui-input block" type="date" value={periodTo} onChange={event => { setPeriodTo(event.target.value); setPage(1); }} /></label>
        <label className="text-label">Invoice status<select className="ui-input block" value={invoiceStatus} onChange={event => { setInvoiceStatus(event.target.value as InvoiceStatus | ""); setPage(1); }}><option value="">All statuses (including failed cycles)</option>{INVOICE_STATUSES.map(status => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
        <button type="button" className="ui-button ui-button-secondary" onClick={() => { setPeriodFrom(""); setPeriodTo(""); setInvoiceStatus(""); setPage(1); }}>Clear cycle filters</button>
      </div>
      {invalidRange && <p role="alert" className="text-error">Period from must not be after period to.</p>}
      {!invalidRange && query.isPending ? <LoadingState title="Loading billing cycles..." /> : null}
      {!invalidRange && query.isError ? (
        <ErrorState title="Unable to load billing cycles" description={getSafeErrorMessage(query.error)} onRetry={() => { void query.refetch(); }} />
      ) : null}
      {!invalidRange && !query.isPending && !query.isError ? (
        <>
          {rows.length === 0 ? (
            <p className="text-body text-muted">No generated billing cycles found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-label">
                <thead><tr className="border-b border-border">
                  <th className="p-2">Period start</th><th className="p-2">Period end</th>
                  <th className="p-2">Scheduled date</th><th className="p-2">Cycle status</th>
                  <th className="p-2">Invoice</th><th className="p-2">Invoice status</th>
                  <th className="p-2">Generated at</th><th className="p-2">Last error</th>
                </tr></thead>
                <tbody>{rows.map(cycle => (
                  <tr key={cycle.id} className="border-b border-border">
                    <td className="p-2">{cycle.periodStart}</td>
                    <td className="p-2">{cycle.periodEnd}</td>
                    <td className="p-2">{cycle.scheduledDate}</td>
                    <td className="p-2">{cycle.status}</td>
                    <td className="p-2">{cycle.invoiceId ? (
                      <Link className="text-primary underline" to={`/invoices/${cycle.invoiceId}`}>{cycle.invoiceNo ?? `Invoice #${cycle.invoiceId}`}</Link>
                    ) : (cycle.invoiceNo ?? "-")}</td>
                    <td className="p-2">{cycle.invoiceStatus ?? "-"}</td>
                    <td className="p-2">{cycle.generatedAt ?? "-"}</td>
                    <td className="max-w-xs break-words p-2">{cycle.lastError ?? "-"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="mt-4">
            <Pagination
              page={page}
              pageSize={pageSize}
              totalRecords={pagination?.totalRecords ?? 0}
              onPageChange={setPage}
              onPageSizeChange={nextSize => { setPageSize(nextSize); setPage(1); }}
              disabled={query.isFetching}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}