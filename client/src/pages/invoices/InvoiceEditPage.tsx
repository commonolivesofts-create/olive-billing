import InvoicePreviewTotals from "./InvoicePreviewTotals";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  INVOICE_DOCUMENT_TYPES,
  INVOICE_TAX_TREATMENTS,
  type InvoiceDetail,
  type InvoicePreview,
} from "../../api/invoices.schemas";
import type { Customer, Service, TaxRate } from "../../api/masters.schemas";
import {
  useInvoiceDetailQuery,
  useUpdateInvoiceMutation,
  useInvoicePreviewMutation,
} from "../../hooks/useInvoices";
import {
  useMasterListQuery,
  useTaxRateOptionsQuery,
} from "../../hooks/useMasters";
import { useBankAccountsQuery } from "../../hooks/useSettings";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import {
  INVOICE_DOCUMENT_TYPE_LABELS,
  INVOICE_TAX_TREATMENT_LABELS,
  emptyInvoiceLine,
  invoiceToFormValues,
  quoteVersion,
  validateDraftInput,
  type InvoiceFormValues,
  type InvoiceLineFormValues,
} from "./invoiceFormHelpers";

export default function InvoiceEditPage() {
  const { id } = useParams<{ id: string }>();
  const query = useInvoiceDetailQuery(id);

  if (!id) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Invoice not found"
          description="The invoice you requested does not exist."
        />
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState title="Loading invoice..." />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Unable to load invoice"
          description={getSafeErrorMessage(query.error)}
          onRetry={() => {
            void query.refetch();
          }}
        />
      </div>
    );
  }

  const invoice = query.data?.data;

  if (!invoice) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Invoice not found"
          description="The invoice you requested does not exist."
        />
      </div>
    );
  }

  if (invoice.status !== "DRAFT") {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Cannot edit this invoice"
          description={
            invoice.status === "ISSUED"
              ? "Issued invoices cannot be edited."
              : invoice.status === "CANCELLED"
                ? "Cancelled invoices cannot be edited."
                : "Only draft invoices can be edited."
          }
        />
      </div>
    );
  }

  return <InvoiceEditForm key={invoice.id} invoice={invoice} />;
}

function InvoiceEditForm({ invoice }: { invoice: InvoiceDetail }) {
  const navigate = useNavigate();

  const [values, setValues] = useState<InvoiceFormValues>(() =>
    invoiceToFormValues(invoice),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customersQuery = useMasterListQuery("customers", {
    page: 1,
    limit: 100,
    status: "all",
    sortBy: "name",
    sortOrder: "asc",
  }, true);
  const servicesQuery = useMasterListQuery("services", {
    page: 1,
    limit: 100,
    status: "all",
    sortBy: "name",
    sortOrder: "asc",
  }, true);
  const taxRatesQuery = useTaxRateOptionsQuery();
  const banksQuery = useBankAccountsQuery();

  const updateMutation = useUpdateInvoiceMutation();
  const previewMutation = useInvoicePreviewMutation();
  const [preview, setPreview] = useState<{ data: InvoicePreview; values: InvoiceFormValues } | null>(null);
  const recurring = invoice.billingPlanId !== null;
  async function handlePreview() {
    setPreview(null);
    setErrors({});
    setSubmissionError(null);
    const result = validateDraftInput(values);
    if (!result.input) { setErrors(result.errors); return; }
    const generation = getSessionGeneration();
    try {
      const response = await previewMutation.mutateAsync(result.input);
      if (generation === getSessionGeneration()) setPreview({ data: response.data, values });
    } catch (error) {
      if (generation === getSessionGeneration()) setSubmissionError(getSafeErrorMessage(error));
    }
  }

  const customers = (customersQuery.data?.data ?? []) as Customer[];
  const services = (servicesQuery.data?.data ?? []) as Service[];
  const taxRates = (taxRatesQuery.data ?? []) as TaxRate[];
  const banks = banksQuery.data?.banks ?? [];

  const busy = submitting || updateMutation.isPending;

  function updateField<K extends keyof InvoiceFormValues>(
    field: K,
    value: InvoiceFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  function handleCustomerChange(customerId: string) {
    const customer = customers.find((item) => item.id === customerId);
    setValues((previous) => ({
      ...previous,
      customerId,
      currency: customer ? customer.currency : previous.currency,
    }));
  }

  function updateLine(
    index: number,
    field: keyof InvoiceLineFormValues,
    value: string,
  ) {
    setValues((previous) => {
      const lines = [...previous.lines];
      const line = { ...lines[index], [field]: value };

      if (field === "serviceId") {
        const service = services.find((item) => item.id === value);
        if (service) {
          line.description = service.description;
          line.unit = service.unit;
          line.unitRate = service.rate;
          line.taxRateId = service.taxRateId ?? "";
          line.sacCode = service.sac ?? "";
        }
      }

      lines[index] = line;
      return { ...previous, lines };
    });
  }

  function addLine() {
    setValues((previous) => ({
      ...previous,
      lines: [...previous.lines, emptyInvoiceLine()],
    }));
  }

  function removeLine(index: number) {
    setValues((previous) => ({
      ...previous,
      lines: previous.lines.filter((_, lineIndex) => lineIndex !== index),
    }));
  }

  async function handleUpdate() {
    setErrors({});
    setSubmissionError(null);

    const result = validateDraftInput(values);
    if (!result.input) {
      setErrors(result.errors);
      return;
    }

    const generation = getSessionGeneration();
    setSubmitting(true);

    try {
      await updateMutation.mutateAsync({
        id: invoice.id,
        input: result.input,
        ifMatch: quoteVersion(invoice.version),
      });

      if (generation !== getSessionGeneration()) return;
      navigate(`/invoices/${invoice.id}`);
    } catch (error) {
      if (generation !== getSessionGeneration()) return;

      if (error instanceof Error && "details" in error) {
        const details = (
          error as { details?: Array<{ field: string; message: string }> }
        ).details;
        if (Array.isArray(details) && details.length > 0) {
          setErrors(
            Object.fromEntries(
              details.map((detail) => [detail.field, detail.message]),
            ),
          );
        }
      }

      setSubmissionError(getSafeErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  if (
    customersQuery.isPending ||
    servicesQuery.isPending ||
    taxRatesQuery.isPending
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState title="Loading invoice form..." />
      </div>
    );
  }

  if (customersQuery.isError || servicesQuery.isError || taxRatesQuery.isError) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Unable to load master data"
          description="Please try again."
          onRetry={() => {
            void customersQuery.refetch();
            void servicesQuery.refetch();
            void taxRatesQuery.refetch();
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Breadcrumb items={[{ label: "Invoices" }, { label: "Edit Invoice" }]} />

      <PageHeader
        title="Edit Invoice"
        description={`Invoice #${invoice.invoiceNo || invoice.id}`}
      />

      {submissionError && (
        <div
          role="alert"
          className="mb-4 rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
        >
          {submissionError}
        </div>
      )}

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleUpdate();
        }}
      >
        <section className="ui-panel p-4">
          <h2 className="ui-section-title mb-4">Invoice header</h2>
          {recurring && <p className="text-label text-muted mb-3">Customer, currency, document type and service period are locked for recurring invoices.</p>}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Customer" required error={errors.customerId}>
              {(props) => (
                <Select
                  {...props}
                  value={values.customerId}
                  disabled={busy || recurring}
                  options={customers.map((customer) => ({
                    value: customer.id,
                    label: customer.name,
                  }))}
                  placeholder="Select a customer"
                  onChange={(event) => handleCustomerChange(event.target.value)}
                />
              )}
            </FormField>

            <FormField
              label="Document type"
              required
              error={errors.documentType}
            >
              {(props) => (
                <Select
                  {...props}
                  value={values.documentType}
                  disabled={busy || recurring}
                  options={INVOICE_DOCUMENT_TYPES.map((type) => ({
                    value: type,
                    label: INVOICE_DOCUMENT_TYPE_LABELS[type] ?? type,
                  }))}
                  onChange={(event) =>
                    updateField(
                      "documentType",
                      event.target.value as InvoiceFormValues["documentType"],
                    )
                  }
                />
              )}
            </FormField>

            <FormField label="Invoice date" required error={errors.invoiceDate}>
              {(props) => (
                <Input
                  {...props}
                  type="date"
                  value={values.invoiceDate}
                  disabled={busy}
                  onChange={(event) =>
                    updateField("invoiceDate", event.target.value)
                  }
                />
              )}
            </FormField>

            <FormField label="Due date" required error={errors.dueDate}>
              {(props) => (
                <Input
                  {...props}
                  type="date"
                  value={values.dueDate}
                  disabled={busy}
                  onChange={(event) =>
                    updateField("dueDate", event.target.value)
                  }
                />
              )}
            </FormField>

            <FormField label="Currency" required error={errors.currency}>
              {(props) => (
                <Input
                  {...props}
                  value={values.currency}
                  maxLength={3}
                  disabled={busy || recurring}
                  onChange={(event) =>
                    updateField("currency", event.target.value.toUpperCase())
                  }
                />
              )}
            </FormField>

            <FormField
              label="Tax treatment"
              required
              error={errors.taxTreatment}
            >
              {(props) => (
                <Select
                  {...props}
                  value={values.taxTreatment}
                  disabled={busy}
                  options={INVOICE_TAX_TREATMENTS.map((treatment) => ({
                    value: treatment,
                    label: INVOICE_TAX_TREATMENT_LABELS[treatment] ?? treatment,
                  }))}
                  onChange={(event) =>
                    updateField(
                      "taxTreatment",
                      event.target.value as InvoiceFormValues["taxTreatment"],
                    )
                  }
                />
              )}
            </FormField>

            {values.currency !== "INR" && (
              <>
                <FormField label="FX rate" required error={errors.fxRate}>
                  {(props) => (
                    <Input
                      {...props}
                      value={values.fxRate}
                      disabled={busy}
                      onChange={(event) =>
                        updateField("fxRate", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="FX rate date"
                  required
                  error={errors.fxRateDate}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="date"
                      value={values.fxRateDate}
                      disabled={busy}
                      onChange={(event) =>
                        updateField("fxRateDate", event.target.value)
                      }
                    />
                  )}
                </FormField>
              </>
            )}

            {values.documentType === "BILLING_PERIOD" && (
              <>
                <FormField label="Period start" error={errors.periodStart}>
                  {(props) => (
                    <Input
                      {...props}
                      type="date"
                      value={values.periodStart}
                      disabled={busy || recurring}
                      onChange={(event) =>
                        updateField("periodStart", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField label="Period end" error={errors.periodEnd}>
                  {(props) => (
                    <Input
                      {...props}
                      type="date"
                      value={values.periodEnd}
                      disabled={busy || recurring}
                      onChange={(event) =>
                        updateField("periodEnd", event.target.value)
                      }
                    />
                  )}
                </FormField>
              </>
            )}

            <FormField label="PO reference" error={errors.poReference}>
              {(props) => (
                <Input
                  {...props}
                  value={values.poReference}
                  disabled={busy}
                  onChange={(event) =>
                    updateField("poReference", event.target.value)
                  }
                />
              )}
            </FormField>

            <FormField label="Place of supply" error={errors.placeOfSupply}>
              {(props) => (
                <Input
                  {...props}
                  value={values.placeOfSupply}
                  disabled={busy}
                  onChange={(event) =>
                    updateField("placeOfSupply", event.target.value)
                  }
                />
              )}
            </FormField>

            <FormField label="Bank account" error={errors.bankAccountId}>
              {(props) => (
                <Select
                  {...props}
                  value={values.bankAccountId}
                  disabled={busy}
                  options={banks.map((bank) => ({
                    value: bank.id,
                    label: bank.isDefault
                      ? `${bank.bankName} (default)`
                      : bank.bankName,
                  }))}
                  placeholder="No bank account"
                  onChange={(event) =>
                    updateField("bankAccountId", event.target.value)
                  }
                />
              )}
            </FormField>

            <FormField label="Notes" error={errors.notes}>
              {(props) => (
                <Input
                  {...props}
                  value={values.notes}
                  disabled={busy}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              )}
            </FormField>

            <FormField label="Terms" error={errors.terms}>
              {(props) => (
                <Input
                  {...props}
                  value={values.terms}
                  disabled={busy}
                  onChange={(event) => updateField("terms", event.target.value)}
                />
              )}
            </FormField>
          </div>
        </section>

        <section className="ui-panel p-4">
          <h2 className="ui-section-title mb-4">Line items</h2>

          <div className="space-y-3">
            {values.lines.map((line, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-3 rounded-control border border-border p-3 sm:grid-cols-4"
              >
                <FormField
                  label="Service"
                  error={errors[`lines.${index}.serviceId`]}
                >
                  {(props) => (
                    <Select
                      {...props}
                      value={line.serviceId}
                      disabled={busy}
                      options={services.map((service) => ({
                        value: service.id,
                        label: service.name,
                      }))}
                      placeholder="No service"
                      onChange={(event) =>
                        updateLine(index, "serviceId", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Description"
                  required
                  error={errors[`lines.${index}.description`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      value={line.description}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "description", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Quantity"
                  required
                  error={errors[`lines.${index}.quantity`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      step="any"
                      min="0"
                      value={line.quantity}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "quantity", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Unit rate"
                  required
                  error={errors[`lines.${index}.unitRate`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      step="any"
                      value={line.unitRate}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "unitRate", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Unit"
                  required
                  error={errors[`lines.${index}.unit`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      value={line.unit}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "unit", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Discount"
                  error={errors[`lines.${index}.discountAmount`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      step="any"
                      value={line.discountAmount}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "discountAmount", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Tax rate"
                  error={errors[`lines.${index}.taxRateId`]}
                >
                  {(props) => (
                    <Select
                      {...props}
                      value={line.taxRateId}
                      disabled={busy}
                      options={taxRates.map((rate) => ({
                        value: rate.id,
                        label: rate.name,
                      }))}
                      placeholder="No tax rate"
                      onChange={(event) =>
                        updateLine(index, "taxRateId", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="SAC code"
                  error={errors[`lines.${index}.sacCode`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      value={line.sacCode}
                      disabled={busy}
                      onChange={(event) =>
                        updateLine(index, "sacCode", event.target.value)
                      }
                    />
                  )}
                </FormField>

                <div className="flex items-end">
                  <Button
                    variant="secondary"
                    onClick={() => removeLine(index)}
                    disabled={busy || values.lines.length <= 1}
                  >
                    Remove line
                  </Button>
                </div>
              </div>
            ))}

            <Button variant="secondary" onClick={addLine} disabled={busy}>
              Add line
            </Button>
          </div>
        </section>

        {preview?.values === values && <InvoicePreviewTotals preview={preview.data} currency={values.currency} />}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} loading={previewMutation.isPending} onClick={() => void handlePreview()}>Preview</Button>
          <Button type="submit" loading={busy} loadingText="Updating...">
            Update Invoice
          </Button>
          <Button
            variant="secondary"
            onClick={() => navigate(`/invoices/${invoice.id}`)}
            disabled={busy}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
