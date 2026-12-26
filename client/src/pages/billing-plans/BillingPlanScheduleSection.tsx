import { useState } from "react";
import { getSafeErrorMessage } from "../../api/errors";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import { useBillingPlanScheduleQuery } from "../../hooks/useBillingPlans";

const PAGE_SIZE = 20;

export default function BillingPlanScheduleSection({ planId }: { planId: string }) {
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const cursor = cursors[cursors.length - 1];
  const query = useBillingPlanScheduleQuery(planId, {
    limit: PAGE_SIZE,
    ...(cursor ? { cursor } : {}),
  });
  const projection = query.data?.data;

  return (
    <section className="ui-panel mb-4 p-4" aria-label="Billing schedule projections">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="ui-section-title">Billing schedule</h2>
          <p className="text-label text-muted">Projected billing periods. No invoices are generated here.</p>
        </div>
        <span className="text-label text-muted">Page {cursors.length}</span>
      </div>
      {query.isPending ? <LoadingState title="Loading billing schedule..." /> : null}
      {query.isError ? (
        <ErrorState title="Unable to load billing schedule" description={getSafeErrorMessage(query.error)} onRetry={() => { void query.refetch(); }} />
      ) : null}
      {projection ? (
        <>
          {projection.periods.length === 0 ? (
            <p className="text-body text-muted">No projected billing periods available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-label">
                <thead><tr className="border-b border-border">
                  <th className="p-2">Period start</th><th className="p-2">Period end</th>
                  <th className="p-2">Scheduled date</th><th className="p-2">Next period</th>
                  <th className="p-2">Partial</th><th className="p-2">Due</th>
                  <th className="p-2">Can generate</th><th className="p-2">Review</th>
                </tr></thead>
                <tbody>{projection.periods.map((period, index) => (
                  <tr key={`${period.periodStart}-${period.periodEnd}-${index}`} className="border-b border-border">
                    <td className="p-2">{period.periodStart}</td>
                    <td className="p-2">{period.periodEnd}</td>
                    <td className="p-2">{period.scheduledDate}</td>
                    <td className="p-2">{period.nextPeriodStart ?? "-"}</td>
                    <td className="p-2">{period.partial ? "Yes" : "No"}</td>
                    <td className="p-2">{period.due ? "Yes" : "No"}</td>
                    <td className="p-2">{period.canGenerate ? "Yes" : "No"}</td>
                    <td className="p-2">{period.requiresReview ? "Required" : "-"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" disabled={cursors.length === 1 || query.isFetching} onClick={() => setCursors(previous => previous.slice(0, -1))}>Previous periods</Button>
            <Button variant="secondary" disabled={!projection.nextCursor || query.isFetching} onClick={() => {
              if (projection.nextCursor) setCursors(previous => [...previous, projection.nextCursor!]);
            }}>Next periods</Button>
          </div>
        </>
      ) : null}
    </section>
  );
}