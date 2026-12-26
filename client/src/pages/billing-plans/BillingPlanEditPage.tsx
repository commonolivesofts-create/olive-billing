import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { BILLING_PLAN_FREQUENCIES, BILLING_PLAN_TIMINGS } from "../../api/billingPlans.schemas";
import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import { INVOICE_TAX_TREATMENTS } from "../../api/invoices.schemas";
import type { Customer, Service, TaxRate } from "../../api/masters.schemas";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import { useBillingPlanDetailQuery, useUpdateBillingPlanMutation } from "../../hooks/useBillingPlans";
import { useMasterListQuery, useTaxRateOptionsQuery } from "../../hooks/useMasters";
import { useBankAccountsQuery } from "../../hooks/useSettings";
import { emptyInvoiceLine, INVOICE_TAX_TREATMENT_LABELS, type InvoiceLineFormValues } from "../invoices/invoiceFormHelpers";
import { billingPlanToFormValues, validateBillingPlanForm, type BillingPlanFormValues } from "./billingPlanFormHelpers";

export default function BillingPlanEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const planQuery = useBillingPlanDetailQuery(id);
  const customersQuery = useMasterListQuery("customers", { page: 1, limit: 100, status: "active", sortBy: "name", sortOrder: "asc" }, true);
  const servicesQuery = useMasterListQuery("services", { page: 1, limit: 100, status: "active", sortBy: "name", sortOrder: "asc" }, true);
  const taxRatesQuery = useTaxRateOptionsQuery();
  const banksQuery = useBankAccountsQuery();
  const mutation = useUpdateBillingPlanMutation();
  const [editedDraft, setEditedDraft] = useState<{ id: string; version: number; values: BillingPlanFormValues } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const plan = planQuery.data?.data;

  const initialDraft = plan && id ? { id, version: plan.version, values: billingPlanToFormValues(plan) } : null;
  const draft = editedDraft?.id === id ? editedDraft : initialDraft;
  function setDraft(update: React.SetStateAction<{ id: string; version: number; values: BillingPlanFormValues } | null>) {
    setEditedDraft(previous => {
      const current = previous?.id === id ? previous : initialDraft;
      return typeof update === "function" ? update(current) : update;
    });
  }

  const customers = (customersQuery.data?.data ?? []) as Customer[];
  const services = (servicesQuery.data?.data ?? []) as Service[];
  const taxRates = (taxRatesQuery.data ?? []) as TaxRate[];
  const banks = banksQuery.data?.banks ?? [];
  const busy = submitting || mutation.isPending;
  const values = draft && draft.id === id ? draft.values : null;

  function updateField<K extends keyof BillingPlanFormValues>(key: K, value: BillingPlanFormValues[K]) {
    setDraft(previous => previous ? { ...previous, values: { ...previous.values, [key]: value } } : previous);
    setErrors(previous => ({ ...previous, [key]: "" }));
  }
  function updateLine(index: number, field: keyof InvoiceLineFormValues, value: string) {
    setDraft(previous => {
      if (!previous) return previous;
      const lines = [...previous.values.lines];
      const line = { ...lines[index], [field]: value };
      if (field === "serviceId") {
        const service = services.find(item => item.id === value);
        if (service) {
          line.description = service.description;
          line.unit = service.unit;
          line.unitRate = service.rate;
          line.taxRateId = service.taxRateId ?? "";
          line.sacCode = service.sac ?? "";
        }
      }
      lines[index] = line;
      return { ...previous, values: { ...previous.values, lines } };
    });
    setErrors(previous => ({ ...previous, [`lines.${index}.${field}`]: "", lines: "" }));
  }
  async function reloadAfterConflict() {
    const generation = getSessionGeneration();
    const result = await planQuery.refetch();
    if (generation !== getSessionGeneration() || !result.data?.data || !id) return;
    setDraft({ id, version: result.data.data.version, values: billingPlanToFormValues(result.data.data) });
    setConflict(false);
    setSubmissionError(null);
    setErrors({});
  }
  async function submit() {
    if (busy || !id || !draft || !values || conflict) return;
    setSubmissionError(null);
    const result = validateBillingPlanForm(values, plan?.active ?? true);
    if (!result.input) { setErrors(result.errors); return; }
    setErrors({});
    const generation = getSessionGeneration();
    setSubmitting(true);
    try {
      await mutation.mutateAsync({ id, input: result.input, ifMatch: `"${draft.version}"` });
      if (generation !== getSessionGeneration()) return;
      navigate(`/billing-plans/${id}`);
    } catch (error) {
      if (generation !== getSessionGeneration()) return;
      const status = (error as { status?: number; statusCode?: number }).status ?? (error as { statusCode?: number }).statusCode;
      if (status === 409 || status === 412) {
        setConflict(true);
        setSubmissionError("This billing plan was changed by another user. Reload the latest version before editing again. Unsaved changes will be discarded.");
        return;
      }
      if (error instanceof Error && "details" in error) {
        const details = (error as { details?: Array<{ field: string; message: string }> }).details;
        if (Array.isArray(details)) setErrors(Object.fromEntries(details.map(detail => [detail.field, detail.message])));
      }
      setSubmissionError(getSafeErrorMessage(error));
    } finally { setSubmitting(false); }
  }

  if (!id) return <ErrorState title="Billing plan ID is missing" description="Return to Billing Plans and choose a plan." />;
  if (planQuery.isPending || customersQuery.isPending || servicesQuery.isPending || taxRatesQuery.isPending || !values) {
    if (planQuery.isError || customersQuery.isError || servicesQuery.isError || taxRatesQuery.isError) {
      return <ErrorState title="Unable to load billing plan" description="Please try again." onRetry={() => { void planQuery.refetch(); void customersQuery.refetch(); void servicesQuery.refetch(); void taxRatesQuery.refetch(); }} />;
    }
    return <LoadingState title="Loading billing plan..." />;
  }
  if (planQuery.isError || customersQuery.isError || servicesQuery.isError || taxRatesQuery.isError) {
    return <ErrorState title="Unable to load billing plan" description="Please try again." onRetry={() => { void planQuery.refetch(); void customersQuery.refetch(); void servicesQuery.refetch(); void taxRatesQuery.refetch(); }} />;
  }

  return <div className="min-h-screen">
    <Breadcrumb items={[{ label: "Billing Plans" }, { label: "Edit Billing Plan" }]} />
    <PageHeader title="Edit Billing Plan" description="Update recurring billing settings. Changes require the current plan version." />
    {submissionError && <div role="alert" className="mb-4 rounded-control border border-error/30 bg-error/5 p-3 text-label text-error">{submissionError}</div>}
    {conflict && <div className="mb-4"><Button variant="secondary" disabled={busy} onClick={reloadAfterConflict}>Reload latest version</Button></div>}
    {banksQuery.isError && <p role="alert" className="mb-4 text-label text-error">Bank accounts could not be loaded. Existing bank selection will be preserved.</p>}
    <form className="space-y-4" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <section className="ui-panel p-4"><h2 className="ui-section-title mb-4">Plan details</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="Customer" required error={errors.customerId}>{props => <Select {...props} value={values.customerId} disabled={busy || conflict} options={customers.map(customer => ({ value: customer.id, label: customer.name }))} placeholder="Select a customer" onChange={event => updateField("customerId", event.target.value)} />}</FormField>
        <FormField label="Plan name" required error={errors.name}>{props => <Input {...props} value={values.name} maxLength={200} disabled={busy || conflict} onChange={event => updateField("name", event.target.value)} />}</FormField>
        <FormField label="Contract reference" error={errors.contractRef}>{props => <Input {...props} value={values.contractRef} maxLength={200} disabled={busy || conflict} onChange={event => updateField("contractRef", event.target.value)} />}</FormField>
        <FormField label="Start date" required error={errors.startDate}>{props => <Input {...props} type="date" value={values.startDate} disabled={busy || conflict} onChange={event => updateField("startDate", event.target.value)} />}</FormField>
        <FormField label="End date" error={errors.endDate}>{props => <Input {...props} type="date" value={values.endDate} disabled={busy || conflict} onChange={event => updateField("endDate", event.target.value)} />}</FormField>
        <FormField label="Frequency" required error={errors.frequency}>{props => <Select {...props} value={values.frequency} disabled={busy || conflict} options={BILLING_PLAN_FREQUENCIES.map(value => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase() }))} onChange={event => updateField("frequency", event.target.value as BillingPlanFormValues["frequency"])} />}</FormField>
        <FormField label="Billing timing" required error={errors.billingTiming}>{props => <Select {...props} value={values.billingTiming} disabled={busy || conflict} options={BILLING_PLAN_TIMINGS.map(value => ({ value, label: value === "ADVANCE" ? "Advance" : "Arrears" }))} onChange={event => updateField("billingTiming", event.target.value as BillingPlanFormValues["billingTiming"])} />}</FormField>
        <FormField label="Currency" required error={errors.currency}>{props => <Input {...props} value={values.currency} maxLength={3} disabled={busy || conflict} onChange={event => updateField("currency", event.target.value.toUpperCase())} />}</FormField>
        <FormField label="Due days" required error={errors.dueDays}>{props => <Input {...props} type="number" min="0" max="365" step="1" value={values.dueDays} disabled={busy || conflict} onChange={event => updateField("dueDays", event.target.value)} />}</FormField>
        <FormField label="Tax treatment" required error={errors.taxTreatment}>{props => <Select {...props} value={values.taxTreatment} disabled={busy || conflict} options={INVOICE_TAX_TREATMENTS.map(value => ({ value, label: INVOICE_TAX_TREATMENT_LABELS[value] ?? value }))} onChange={event => updateField("taxTreatment", event.target.value as BillingPlanFormValues["taxTreatment"])} />}</FormField>
        <FormField label="Place of supply" error={errors.placeOfSupply}>{props => <Input {...props} value={values.placeOfSupply} maxLength={100} disabled={busy || conflict} onChange={event => updateField("placeOfSupply", event.target.value)} />}</FormField>
        <FormField label="Bank account" error={errors.bankAccountId}>{props => <Select {...props} value={values.bankAccountId} disabled={busy || conflict || banksQuery.isError} options={banks.map(bank => ({ value: bank.id, label: bank.isDefault ? `${bank.bankName} (default)` : bank.bankName }))} placeholder="No bank account" onChange={event => updateField("bankAccountId", event.target.value)} />}</FormField>
        <FormField label="Previous invoice reference" error={errors.previousInvoiceReference}>{props => <Input {...props} value={values.previousInvoiceReference} maxLength={200} disabled={busy || conflict} onChange={event => updateField("previousInvoiceReference", event.target.value)} />}</FormField>
      </div></section>
      <section className="ui-panel p-4"><h2 className="ui-section-title mb-4">Recurring invoice lines</h2>
        {errors.lines && <p role="alert" className="ui-field-error mb-3">{errors.lines}</p>}
        <div className="space-y-3">{values.lines.map((line, index) => <div key={index} className="grid grid-cols-1 gap-3 rounded-control border border-border p-3 sm:grid-cols-4">
          <FormField label="Service" error={errors[`lines.${index}.serviceId`]}>{props => <Select {...props} value={line.serviceId} disabled={busy || conflict} options={services.map(service => ({ value: service.id, label: service.name }))} placeholder="No service" onChange={event => updateLine(index, "serviceId", event.target.value)} />}</FormField>
          <FormField label="Description" required error={errors[`lines.${index}.description`]}>{props => <Input {...props} value={line.description} disabled={busy || conflict} onChange={event => updateLine(index, "description", event.target.value)} />}</FormField>
          <FormField label="Quantity" required error={errors[`lines.${index}.quantity`]}>{props => <Input {...props} type="number" min="0" step="any" value={line.quantity} disabled={busy || conflict} onChange={event => updateLine(index, "quantity", event.target.value)} />}</FormField>
          <FormField label="Unit rate" required error={errors[`lines.${index}.unitRate`]}>{props => <Input {...props} type="number" min="0" step="any" value={line.unitRate} disabled={busy || conflict} onChange={event => updateLine(index, "unitRate", event.target.value)} />}</FormField>
          <FormField label="Unit" required error={errors[`lines.${index}.unit`]}>{props => <Input {...props} value={line.unit} disabled={busy || conflict} onChange={event => updateLine(index, "unit", event.target.value)} />}</FormField>
          <FormField label="Discount" error={errors[`lines.${index}.discountAmount`]}>{props => <Input {...props} type="number" min="0" step="any" value={line.discountAmount} disabled={busy || conflict} onChange={event => updateLine(index, "discountAmount", event.target.value)} />}</FormField>
          <FormField label="Tax rate" error={errors[`lines.${index}.taxRateId`]}>{props => <Select {...props} value={line.taxRateId} disabled={busy || conflict} options={taxRates.map(rate => ({ value: rate.id, label: rate.name }))} placeholder="No tax rate" onChange={event => updateLine(index, "taxRateId", event.target.value)} />}</FormField>
          <FormField label="SAC code" error={errors[`lines.${index}.sacCode`]}>{props => <Input {...props} value={line.sacCode} disabled={busy || conflict} onChange={event => updateLine(index, "sacCode", event.target.value)} />}</FormField>
          <div className="flex items-end"><Button variant="secondary" disabled={busy || conflict || values.lines.length <= 1} onClick={() => { setDraft(previous => previous ? { ...previous, values: { ...previous.values, lines: previous.values.lines.filter((_, i) => i !== index) } } : previous); setErrors({}); }}>Remove line</Button></div>
        </div>)}
          <Button variant="secondary" disabled={busy || conflict || values.lines.length >= 40} onClick={() => setDraft(previous => previous ? { ...previous, values: { ...previous.values, lines: [...previous.values.lines, emptyInvoiceLine()] } } : previous)}>Add line</Button>
        </div>
      </section>
      <div className="flex flex-wrap gap-2"><Button type="submit" loading={busy} loadingText="Saving..." disabled={conflict}>Save Changes</Button><Button variant="secondary" disabled={busy} onClick={() => navigate(`/billing-plans/${id}`)}>Cancel</Button></div>
    </form>
  </div>;
}
