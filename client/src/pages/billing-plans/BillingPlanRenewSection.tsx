import { useState } from "react";
import { useNavigate } from "react-router";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import { useRenewBillingPlanMutation } from "../../hooks/useBillingPlans";
import { billingPlanToFormValues, validateBillingPlanForm, type BillingPlanFormValues } from "./billingPlanFormHelpers";
import { emptyInvoiceLine, INVOICE_TAX_TREATMENT_LABELS } from "../invoices/invoiceFormHelpers";
import { INVOICE_TAX_TREATMENTS } from "../../api/invoices.schemas";
import { useMasterListQuery, useTaxRateOptionsQuery } from "../../hooks/useMasters";
import { useBankAccountsQuery } from "../../hooks/useSettings";

const businessDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function successorStart(plan: BillingPlanDetail) {
  if (plan.nextPeriodStart) return plan.nextPeriodStart;
  if (plan.status !== "COMPLETED" || !plan.endDate) return null;
  const date = new Date(`${plan.endDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export default function BillingPlanRenewSection({ plan }: { plan: BillingPlanDetail }) {
  const navigate = useNavigate();
  const mutation = useRenewBillingPlanMutation();
  const servicesQuery = useMasterListQuery("services", { page: 1, limit: 100, status: "active", sortBy: "name", sortOrder: "asc" }, true);
  const taxRatesQuery = useTaxRateOptionsQuery();
  const banksQuery = useBankAccountsQuery();
  const services = servicesQuery.data?.data ?? [];
  const taxRates = taxRatesQuery.data ?? [];
  const banks = banksQuery.data?.banks ?? [];
  const [draft, setDraft] = useState<{ id: string; values: BillingPlanFormValues } | null>(null);
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(() => successorStart(plan) ?? businessDate());
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const start = successorStart(plan);
  const eligible = (plan.status === "ACTIVE" || plan.status === "PAUSED" || plan.status === "COMPLETED") && !plan.successorPlanId && !plan.predecessorPlanId;
  const values = draft?.id === plan.id ? draft.values : { ...billingPlanToFormValues(plan), startDate: start ?? plan.startDate };
  const busy = submitting || mutation.isPending;
  const update = <K extends keyof BillingPlanFormValues>(key: K, value: BillingPlanFormValues[K]) => {
    setDraft({ id: plan.id, values: { ...values, [key]: value } });
    setErrors(previous => ({ ...previous, [key]: "" }));
  };
  const updateLine = (index: number, field: keyof BillingPlanFormValues["lines"][number], value: string) => {
    const lines = values.lines.map((line, i) => i === index ? { ...line, [field]: value } : line);
    update("lines", lines);
  };
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eligible || busy || conflict) return;
    setMessage("");
    const result = validateBillingPlanForm({ ...values, customerId: plan.customerId, currency: plan.currency, startDate: start ?? values.startDate }, true);
    const nextErrors = { ...result.errors };
    if (!start) nextErrors.startDate = "The successor start date is not available. Contact the backend developer.";
    if (effectiveDate !== start) nextErrors.effectiveDate = "Effective date must equal the successor start date.";
    if (!reason.trim() || reason.trim().length > 500) nextErrors.reason = "Enter a reason between 1 and 500 characters.";
    if (!confirmed) nextErrors.confirmed = "Confirm the renewal before proceeding.";
    if (!result.input || Object.keys(nextErrors).length) { setErrors(nextErrors); return; }
    setErrors({});
    const generation = getSessionGeneration();
    setSubmitting(true);
    try {
      const response = await mutation.mutateAsync({ id: plan.id, input: { effectiveDate, reason: reason.trim(), plan: { ...result.input, customerId: plan.customerId, currency: plan.currency, startDate: start! } }, ifMatch: `"${plan.version}"` });
      if (generation !== getSessionGeneration()) return;
      navigate(`/billing-plans/${response.data.id}`);
    } catch (error) {
      if (generation !== getSessionGeneration()) return;
      const status = (error as { status?: number; statusCode?: number }).status ?? (error as { statusCode?: number }).statusCode;
      if (status === 409 || status === 412) { setConflict(true); setMessage("Plan changed or is no longer eligible. Reload the page and review the latest plan before retrying."); }
      else { setMessage(getSafeErrorMessage(error)); }
    } finally { setSubmitting(false); }
  }
  if (!eligible) return null;
  const inputClass = "w-full rounded-control border border-border bg-surface px-3 py-2 text-body";
  const field = (label: string, key: keyof BillingPlanFormValues, type = "text", readOnly = false) => <label className="block text-label" key={key}>{label}<input className={inputClass} type={type} value={String(values[key])} readOnly={readOnly} disabled={busy || conflict || readOnly} onChange={e => update(key, e.target.value as never)} />{errors[key] && <span className="text-error" role="alert">{errors[key]}</span>}</label>;
  return <section className="ui-panel mb-4 p-4" aria-label="Renew billing plan">
    <h2 className="ui-section-title mb-2">Renew billing plan</h2>
    <p className="mb-3 text-label text-muted">Renewal creates a new successor plan. Existing invoices and historical billing cycles remain unchanged. The backend verifies eligibility and continuity.</p>
    <form onSubmit={e => { void submit(e); }} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-label">Effective date (Asia/Kolkata)<input className={inputClass} type="date" value={effectiveDate} disabled={busy || conflict} onChange={e => setEffectiveDate(e.target.value)} />{errors.effectiveDate && <span className="text-error" role="alert">{errors.effectiveDate}</span>}</label>
        <label className="text-label">Reason (required)<input className={inputClass} maxLength={500} value={reason} disabled={busy || conflict} onChange={e => setReason(e.target.value)} />{errors.reason && <span className="text-error" role="alert">{errors.reason}</span>}</label>
        {field("Customer ID (locked)", "customerId", "text", true)}
        {field("Currency (locked)", "currency", "text", true)}
        {field("Successor start date (locked)", "startDate", "date", true)}
        {field("Successor end date", "endDate", "date")}
        {field("Plan name", "name")}
        {field("Contract reference", "contractRef")}
        <label className="text-label">Frequency<select className={inputClass} value={values.frequency} disabled={busy || conflict} onChange={e => update("frequency", e.target.value as BillingPlanFormValues["frequency"])}>{["MONTHLY", "QUARTERLY", "YEARLY"].map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="text-label">Billing timing<select className={inputClass} value={values.billingTiming} disabled={busy || conflict} onChange={e => update("billingTiming", e.target.value as BillingPlanFormValues["billingTiming"])}>{["ADVANCE", "ARREARS"].map(x => <option key={x}>{x}</option>)}</select></label>
        {field("Due days", "dueDays", "number")}
        <label className="text-label">Tax treatment<select aria-label="Tax treatment" className={inputClass} value={values.taxTreatment} disabled={busy || conflict} onChange={e => update("taxTreatment", e.target.value as BillingPlanFormValues["taxTreatment"])}>{INVOICE_TAX_TREATMENTS.map(x => <option key={x} value={x}>{INVOICE_TAX_TREATMENT_LABELS[x] ?? x}</option>)}</select></label>
        {field("Place of supply", "placeOfSupply")}
        <label className="text-label">Bank account<select aria-label="Bank account" className={inputClass} value={values.bankAccountId} disabled={busy || conflict || banksQuery.isError || banksQuery.isPending} onChange={e => update("bankAccountId", e.target.value)}><option value="">No bank account</option>{banks.map(bank => <option key={bank.id} value={bank.id}>{bank.bankName}{bank.isDefault ? " (default)" : ""}</option>)}{values.bankAccountId && !banks.some(bank => bank.id === values.bankAccountId) ? <option value={values.bankAccountId}>Existing bank selection (unavailable)</option> : null}</select></label>
        {field("Previous invoice reference", "previousInvoiceReference")}
      </div>
      <div className="space-y-3"><h3 className="font-medium">Successor invoice lines</h3>
        {values.lines.map((line, index) => <div key={index} className="grid grid-cols-1 gap-3 rounded-control border border-border p-3 sm:grid-cols-4">
          <label className="text-label">Service<select aria-label={`Service ${index + 1}`} className={inputClass} value={line.serviceId} disabled={busy || conflict || servicesQuery.isPending || servicesQuery.isError} onChange={e => updateLine(index, "serviceId", e.target.value)}><option value="">No service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}{line.serviceId && !services.some(service => service.id === line.serviceId) ? <option value={line.serviceId}>Existing service (unavailable)</option> : null}</select></label>
          {(["description", "unit", "quantity", "unitRate", "discountAmount", "sacCode"] as const).map(key => <label key={key} className="text-label">{key}<input className={inputClass} value={line[key]} disabled={busy || conflict} onChange={e => updateLine(index, key, e.target.value)} />{errors[`lines.${index}.${key}`] && <span role="alert" className="text-error">{errors[`lines.${index}.${key}`]}</span>}</label>)}
          <label className="text-label">Tax rate<select aria-label={`Tax rate ${index + 1}`} className={inputClass} value={line.taxRateId} disabled={busy || conflict || taxRatesQuery.isPending || taxRatesQuery.isError} onChange={e => updateLine(index, "taxRateId", e.target.value)}><option value="">No tax rate</option>{taxRates.map(rate => <option key={rate.id} value={rate.id}>{rate.name}</option>)}{line.taxRateId && !taxRates.some(rate => rate.id === line.taxRateId) ? <option value={line.taxRateId}>Existing tax rate (unavailable)</option> : null}</select></label>
          <button type="button" className="text-primary underline" disabled={busy || conflict || values.lines.length <= 1} onClick={() => update("lines", values.lines.filter((_, i) => i !== index))}>Remove line</button>
        </div>)}
        {errors.lines && <p role="alert" className="text-error">{errors.lines}</p>}
        <button type="button" className="text-primary underline" disabled={busy || conflict || values.lines.length >= 40} onClick={() => update("lines", [...values.lines, emptyInvoiceLine()])}>Add line</button>
      </div>
      <label className="flex gap-2 text-label"><input type="checkbox" checked={confirmed} disabled={busy || conflict} onChange={e => setConfirmed(e.target.checked)} />I confirm that this creates a new successor billing plan and does not alter existing invoices.</label>
      {errors.confirmed && <p role="alert" className="text-error">{errors.confirmed}</p>}
      {message && <p role="alert" className="text-error">{message}</p>}
      {conflict && <button type="button" className="text-primary underline" onClick={() => window.location.reload()}>Reload latest plan</button>}
      <button type="submit" className="rounded-control bg-primary px-4 py-2 text-white disabled:opacity-50" disabled={busy || conflict || !start}>{busy ? "Renewing..." : "Confirm renewal"}</button>
    </form>
  </section>;
}
