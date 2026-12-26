import { useState } from "react";
import { getSafeErrorMessage } from "../../api/errors";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import { useBillingPlanEventsQuery } from "../../hooks/useBillingPlans";

export default function BillingPlanEventsSection({ planId }: { planId: string }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = useBillingPlanEventsQuery(planId, { page, limit: pageSize });
  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination;

  return (
    <section className="ui-panel mb-4 p-4" aria-label="Billing plan activity history">
      <div className="mb-4">
        <h2 className="ui-section-title">Activity history</h2>
        <p className="text-label text-muted">Recorded billing plan actions and their effective dates. This section is read-only.</p>
      </div>
      {query.isPending ? <LoadingState title="Loading billing plan activity..." /> : null}
      {query.isError ? (
        <ErrorState title="Unable to load activity history" description={getSafeErrorMessage(query.error)} onRetry={() => { void query.refetch(); }} />
      ) : null}
      {!query.isPending && !query.isError ? (
        <>
          {rows.length === 0 ? (
            <p className="text-body text-muted">No billing plan activity recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-label">
                <thead><tr className="border-b border-border">
                  <th className="p-2">Action</th><th className="p-2">Effective date</th>
                  <th className="p-2">Reason</th><th className="p-2">Actor user ID</th>
                  <th className="p-2">Related plan ID</th><th className="p-2">Recorded at</th>
                </tr></thead>
                <tbody>{rows.map(event => (
                  <tr key={event.id} className="border-b border-border">
                    <td className="p-2">{event.action}</td>
                    <td className="p-2">{event.effectiveDate}</td>
                    <td className="max-w-xs break-words p-2">{event.reason || "-"}</td>
                    <td className="p-2">{event.actorUserId ?? "-"}</td>
                    <td className="p-2">{event.relatedPlanId ?? "-"}</td>
                    <td className="p-2">{event.createdAt ?? "-"}</td>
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