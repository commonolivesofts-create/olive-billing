import { useEffect, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  billingSettingsSchema,
  type BillingSettings,
} from "../../api/settings.schemas";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Textarea from "../../components/ui/Textarea";
import {
  useBillingSettingsQuery,
  useUpdateBillingSettingsMutation,
} from "../../hooks/useSettings";
import useValidatedForm from "../../hooks/useValidatedForm";

import SettingsFeedback from "./SettingsFeedback";
import {
  handleSettingsMutationError,
  isCancelledApiError,
  isConflictApiError,
} from "./settingsHelpers";

const DEFAULT_BILLING_VALUES: BillingSettings = {
  financialYear: "",
  invoicePrefix: "",
  startingNumber: 1,
  padding: 4,
  creditNotePrefix: "",
  debitNotePrefix: "",
  dueDays: 30,
  currency: "INR",
  terms: "",
  notes: "",
  invoiceFooter: "",
};

const APPROVED_BILLING_FIELDS: Readonly<Record<keyof BillingSettings, string>> =
  {
    financialYear: "Enter a valid financial year in YYYY-YY format.",
    invoicePrefix:
      "Enter a valid invoice prefix (1-12 uppercase letters, digits, /, or -).",
    startingNumber: "Enter a starting number between 1 and 999999999.",
    padding: "Enter a padding value between 1 and 9.",
    creditNotePrefix:
      "Enter a valid credit note prefix (1-12 uppercase letters, digits, /, or -).",
    debitNotePrefix:
      "Enter a valid debit note prefix (1-12 uppercase letters, digits, /, or -).",
    dueDays: "Enter due days between 0 and 365.",
    currency: "Enter a valid 3-letter ISO currency code.",
    terms: "Terms must not exceed 4000 characters.",
    notes: "Notes must not exceed 4000 characters.",
    invoiceFooter: "Invoice footer must not exceed 2000 characters.",
  };

function parseNumberInput(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

export default function InvoiceSettingsSection() {
  const billingQuery = useBillingSettingsQuery();
  const updateMutation = useUpdateBillingSettingsMutation();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<BillingSettings>({
      resolver: zodResolver(billingSettingsSchema),
      defaultValues: DEFAULT_BILLING_VALUES,
    });

  const {
    register,
    reset,
    setError,
    formState: { errors },
  } = form;

  useEffect(() => {
    if (!billingQuery.data) {
      return;
    }

    reset(billingQuery.data.billing ?? DEFAULT_BILLING_VALUES);
  }, [billingQuery.data, reset]);

  const busy = isProcessing || updateMutation.isPending;

  const submit = createSubmitHandler(
    async (values) => {
      const generation = getSessionGeneration();
      setSuccessMessage(null);
      setSubmissionError(null);

      try {
        const response = await updateMutation.mutateAsync(values);

        if (generation !== getSessionGeneration()) {
          return;
        }

        reset(response.data.billing);
        setSuccessMessage("Invoice settings saved.");
      } catch (error) {
        if (
          generation !== getSessionGeneration() ||
          isCancelledApiError(error)
        ) {
          return;
        }

        if (isConflictApiError(error)) {
          setSubmissionError(
            "The billing configuration conflicts with an already-issued document series.",
          );
          return;
        }

        setSubmissionError(
          handleSettingsMutationError(error, APPROVED_BILLING_FIELDS, setError),
        );
      }
    },
    () => {
      setSuccessMessage(null);
      setSubmissionError(null);
    },
  );

  if (billingQuery.isPending) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Invoice Settings
          </h2>
          <p className="mt-1 text-support text-muted">
            Financial year numbering and default invoice information.
          </p>
        </div>

        <LoadingState title="Loading invoice settings..." />
      </div>
    );
  }

  if (billingQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Invoice Settings
          </h2>
          <p className="mt-1 text-support text-muted">
            Financial year numbering and default invoice information.
          </p>
        </div>

        <ErrorState
          title="Unable to load invoice settings"
          description={getSafeErrorMessage(billingQuery.error)}
          onRetry={() => {
            void billingQuery.refetch();
          }}
          retrying={billingQuery.isFetching}
        />
      </div>
    );
  }

  const unconfiguredNotice =
    billingQuery.data.billing === null
      ? "Invoice settings have not been configured yet. Review the defaults, complete required fields, and save."
      : null;

  return (
    <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Invoice Settings
        </h2>
        <p className="mt-1 text-support text-muted">
          Financial year numbering and default invoice information.
        </p>
      </div>

      <SettingsFeedback
        noticeMessage={unconfiguredNotice}
        successMessage={successMessage}
        errorMessage={submissionError}
      />

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">
          Financial Year &amp; Document Numbering
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="Financial Year"
            required
            description="Format YYYY-YY (April–March fiscal year, e.g. 2026-27)."
            error={errors.financialYear?.message}
          >
            {(props) => (
              <Input
                {...register("financialYear")}
                {...props}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Invoice Prefix"
            required
            description="Combined PREFIX/YYYY-YY/number must fit 16 characters."
            error={errors.invoicePrefix?.message}
          >
            {(props) => (
              <Input
                {...register("invoicePrefix")}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Starting Number"
            required
            error={errors.startingNumber?.message}
          >
            {(props) => (
              <Input
                {...register("startingNumber", {
                  setValueAs: parseNumberInput,
                })}
                {...props}
                type="number"
                numericAlign
                min={1}
                max={999999999}
                step={1}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField label="Padding" required error={errors.padding?.message}>
            {(props) => (
              <Input
                {...register("padding", { setValueAs: parseNumberInput })}
                {...props}
                type="number"
                numericAlign
                min={1}
                max={9}
                step={1}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Credit Note Prefix"
            required
            error={errors.creditNotePrefix?.message}
          >
            {(props) => (
              <Input
                {...register("creditNotePrefix")}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Debit Note Prefix"
            required
            error={errors.debitNotePrefix?.message}
          >
            {(props) => (
              <Input
                {...register("debitNotePrefix")}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Payment Defaults</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Due Days" required error={errors.dueDays?.message}>
            {(props) => (
              <Input
                {...register("dueDays", { setValueAs: parseNumberInput })}
                {...props}
                type="number"
                numericAlign
                min={0}
                max={365}
                step={1}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Currency"
            required
            description="Three-letter ISO code (e.g. INR)."
            error={errors.currency?.message}
          >
            {(props) => (
              <Input
                {...register("currency")}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Invoice Content</h3>

        <div className="mt-4 space-y-4">
          <FormField label="Terms" error={errors.terms?.message}>
            {(props) => (
              <Textarea
                {...register("terms")}
                {...props}
                rows={3}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField label="Notes" error={errors.notes?.message}>
            {(props) => (
              <Textarea
                {...register("notes")}
                {...props}
                rows={3}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Invoice Footer"
            error={errors.invoiceFooter?.message}
          >
            {(props) => (
              <Textarea
                {...register("invoiceFooter")}
                {...props}
                rows={2}
                readOnly={busy}
              />
            )}
          </FormField>
        </div>
      </div>

      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="submit"
          loading={busy}
          loadingText="Saving..."
          disabled={busy}
        >
          Save Invoice Settings
        </Button>
      </div>
    </form>
  );
}
