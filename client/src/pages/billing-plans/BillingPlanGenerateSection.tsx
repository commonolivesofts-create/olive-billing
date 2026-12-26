import { useState } from "react";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import Button from "../../components/ui/Button";
import { useBillingPlanScheduleQuery, useGenerateBillingPlanDraftMutation } from "../../hooks/useBillingPlans";

export default function BillingPlanGenerateSection({ plan }: { plan: BillingPlanDetail }) {
  const schedule = useBillingPlanScheduleQuery(plan.id, { limit: 20 });
  const mutation = useGenerateBillingPlanDraftMutation();
  const [confirmed, setConfirmed] = useState(false);
  const [partialConfirmed, setPartialConfirmed] = useState(false);
  const [fxRate, setFxRate] = useState("");
  const [fxRateDate, setFxRateDate] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const period = schedule.data?.data.periods.find(item => item.canGenerate);
  const isForeignCurrency = plan.currency !== "INR";
  const canSubmit = plan.status === "ACTIVE" && Boolean(period) && confirmed && (!period?.partial || partialConfirmed) && (!isForeignCurrency || (Number(fxRate) > 0 && Boolean(fxRateDate))) && !mutation.isPending;
  async function submit() {
    if (!period || !canSubmit) return;
    setResult(null);
    try {
      const response = await mutation.mutateAsync({
        id: plan.id,
        ifMatch: `"${plan.version}"`,
        input: {
          periodStart: period.periodStart,
          fxRate: isForeignCurrency ? fxRate : null,
          fxRateDate: isForeignCurrency ? fxRateDate : null,
          confirmPartialFullRate: period.partial ? partialConfirmed : false,
        },
      });
      setConfirmed(false);
      setPartialConfirmed(false);
      setResult(`Billing cycle ${response.data.id} recorded (${response.data.status}). Review generated cycles and the invoice before issuing.`);
    } catch {
      // Mutation state displays the safe error. Never retry automatically.
    }
  }
  return (
    <section className="ui-panel mb-4 p-4" aria-label="Generate invoice draft">
      <h2 className="ui-section-title">Generate invoice draft</h2>
      <p className="text-label text-muted mb-3">Manual draft generation only. This does not issue or email an invoice.</p>
      {schedule.isPending ? <p className="text-label">Checking eligible billing periods...</p> : null}
      {schedule.isError ? <p role="alert" className="text-label">{getSafeErrorMessage(schedule.error)}</p> : null}
      {plan.status !== "ACTIVE" ? <p className="text-label">Only active plans can generate drafts.</p> : null}
      {!schedule.isPending && !period ? <p className="text-label">No eligible due period is available. Check the schedule and failed cycles.</p> : null}
      {period && plan.status === "ACTIVE" ? (
        <div className="mt-3 grid gap-3">
          <p className="text-body">Period: {period.periodStart} to {period.periodEnd} (scheduled {period.scheduledDate})</p>
          {period.requiresReview ? <p role="alert" className="text-label">This period requires review before generating a draft.</p> : null}
          {period.partial ? (
            <label className="text-label flex gap-2 items-start"><input type="checkbox" checked={partialConfirmed} onChange={event => setPartialConfirmed(event.target.checked)} />I understand this partial period will be billed at the full plan rate unless I adjust the draft before issuing.</label>
          ) : null}
          {isForeignCurrency ? (
            <div className="flex flex-wrap gap-3">
              <label className="text-label">Approved FX rate <input className="ui-input block" type="number" min="0.000001" step="any" value={fxRate} onChange={event => setFxRate(event.target.value)} /></label>
              <label className="text-label">FX rate date <input className="ui-input block" type="date" value={fxRateDate} onChange={event => setFxRateDate(event.target.value)} /></label>
            </div>
          ) : null}
          <label className="text-label flex gap-2 items-start"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm this manual invoice draft generation.</label>
          <div><Button disabled={!canSubmit || period.requiresReview} loading={mutation.isPending} onClick={() => { void submit(); }}>Generate draft</Button></div>
        </div>
      ) : null}
      {mutation.isError ? <p role="alert" className="text-label mt-3">{getSafeErrorMessage(mutation.error)} Refresh plan and cycles before trying again; the outcome may be uncertain.</p> : null}
      {result ? <p role="status" className="text-label mt-3">{result}</p> : null}
    </section>
  );
}