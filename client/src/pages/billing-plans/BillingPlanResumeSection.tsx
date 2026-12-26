import { useState } from "react";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import Button from "../../components/ui/Button";
import { useResumeBillingPlanMutation } from "../../hooks/useBillingPlans";

export default function BillingPlanResumeSection({ plan }: { plan: BillingPlanDetail }) {
  const mutation = useResumeBillingPlanMutation();
  const [effectiveDate, setEffectiveDate] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [success, setSuccess] = useState(false);
  const eligible = plan.status === "PAUSED";
  const valid = eligible && /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) && reason.trim().length >= 1 && reason.trim().length <= 500 && confirmed && !mutation.isPending;

  async function submit() {
    if (!valid) return;
    setSuccess(false);
    try {
      await mutation.mutateAsync({
        id: plan.id,
        ifMatch: `"${plan.version}"`,
        input: { effectiveDate, reason: reason.trim() },
      });
      setConfirmed(false);
      setReason("");
      setSuccess(true);
    } catch {
      // The error is shown below. Never automatically retry a lifecycle mutation.
    }
  }

  return (
    <section className="ui-panel mb-4 p-4" aria-label="Resume billing plan">
      <h2 className="ui-section-title">Resume billing plan</h2>
      <p className="text-label text-muted mb-3">Resuming allows billing to continue. Missed periods are not skipped; the oldest outstanding period remains first.</p>
      {!eligible ? <p className="text-label">Resume is available only for paused plans.</p> : (
        <div className="grid gap-3">
          <label className="text-label">Effective date (Asia/Kolkata business date)
            <input className="ui-input block" type="date" value={effectiveDate} onChange={event => setEffectiveDate(event.target.value)} disabled={mutation.isPending} />
          </label>
          <p className="text-label text-muted">The backend accepts only its current business date. Enter today's date in India.</p>
          <label className="text-label">Reason (1-500 characters)
            <textarea className="ui-input block w-full" rows={2} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} disabled={mutation.isPending} />
          </label>
          <label className="text-label flex gap-2 items-start"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={mutation.isPending} />I confirm this billing plan should be resumed and outstanding billing periods remain due.</label>
          <div><Button disabled={!valid} loading={mutation.isPending} onClick={() => { void submit(); }}>Resume plan</Button></div>
        </div>
      )}
      {mutation.isError ? <p role="alert" className="text-label mt-3">{getSafeErrorMessage(mutation.error)} Refresh the plan before attempting another action.</p> : null}
      {success ? <p role="status" className="text-label mt-3">Billing plan resumed. Plan details and history are being refreshed.</p> : null}
    </section>
  );
}