import { useEffect, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { useWatch } from "react-hook-form";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  taxSettingsSchema,
  type TaxSettings,
} from "../../api/settings.schemas";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import {
  useTaxSettingsQuery,
  useUpdateTaxSettingsMutation,
} from "../../hooks/useSettings";
import useValidatedForm from "../../hooks/useValidatedForm";

import SettingsFeedback from "./SettingsFeedback";
import { emptyToNull, handleSettingsMutationError } from "./settingsHelpers";

const DEFAULT_TAX_VALUES: TaxSettings = {
  irnApplicability: "PENDING_CONFIRMATION",
  lutReference: null,
  lutValidFrom: null,
  lutValidTo: null,
  exportTaxTreatment: "PENDING_CONFIRMATION",
};

const IRN_APPLICABILITY_OPTIONS = [
  { value: "PENDING_CONFIRMATION", label: "Pending Confirmation" },
  { value: "APPLICABLE", label: "Applicable" },
  { value: "NOT_APPLICABLE", label: "Not Applicable" },
] as const;

const EXPORT_TAX_TREATMENT_OPTIONS = [
  { value: "PENDING_CONFIRMATION", label: "Pending Confirmation" },
  { value: "LUT_WITHOUT_IGST", label: "LUT Without IGST" },
  { value: "IGST_PAID", label: "IGST Paid" },
  { value: "NOT_APPLICABLE", label: "Not Applicable" },
] as const;

const APPROVED_TAX_FIELDS: Readonly<Record<keyof TaxSettings, string>> = {
  irnApplicability: "Select a valid IRN applicability option.",
  lutReference: "Enter a valid LUT reference.",
  lutValidFrom: "Enter a valid LUT start date (YYYY-MM-DD).",
  lutValidTo: "Enter a valid LUT end date on or after the start date.",
  exportTaxTreatment: "Select a valid export tax treatment.",
};

export default function GSTExportSection() {
  const taxQuery = useTaxSettingsQuery();
  const updateMutation = useUpdateTaxSettingsMutation();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<TaxSettings>({
      resolver: zodResolver(taxSettingsSchema),
      defaultValues: DEFAULT_TAX_VALUES,
    });

  const {
    control,
    register,
    reset,
    setError,
    formState: { errors },
  } = form;

  const exportTaxTreatment = useWatch({
    control,
    name: "exportTaxTreatment",
  });

  useEffect(() => {
    if (!taxQuery.data) {
      return;
    }

    reset(taxQuery.data.tax ?? DEFAULT_TAX_VALUES);
  }, [taxQuery.data, reset]);

  const busy = isProcessing || updateMutation.isPending;
  const lutRequired = exportTaxTreatment === "LUT_WITHOUT_IGST";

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

        reset(response.data.tax);
        setSuccessMessage("GST / Export settings saved.");
      } catch (error) {
        if (generation !== getSessionGeneration()) {
          return;
        }

        setSubmissionError(
          handleSettingsMutationError(error, APPROVED_TAX_FIELDS, setError),
        );
      }
    },
    () => {
      setSuccessMessage(null);
      setSubmissionError(null);
    },
  );

  if (taxQuery.isPending) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            GST / Export
          </h2>
          <p className="mt-1 text-support text-muted">
            GST e-invoicing applicability and export tax configuration.
          </p>
        </div>

        <LoadingState title="Loading GST / Export settings..." />
      </div>
    );
  }

  if (taxQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            GST / Export
          </h2>
          <p className="mt-1 text-support text-muted">
            GST e-invoicing applicability and export tax configuration.
          </p>
        </div>

        <ErrorState
          title="Unable to load GST / Export settings"
          description={getSafeErrorMessage(taxQuery.error)}
          onRetry={() => {
            void taxQuery.refetch();
          }}
          retrying={taxQuery.isFetching}
        />
      </div>
    );
  }

  const unconfiguredNotice =
    taxQuery.data.tax === null
      ? "GST / Export settings have not been configured yet. Confirm statutory status with your Chartered Accountant before saving final settings."
      : null;

  return (
    <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          GST / Export
        </h2>
        <p className="mt-1 text-support text-muted">
          GST e-invoicing applicability and export tax configuration.
        </p>
      </div>

      <SettingsFeedback
        noticeMessage={unconfiguredNotice}
        successMessage={successMessage}
        errorMessage={submissionError}
      />

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">GST E-Invoicing</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="IRN Applicability"
            required
            description="Confirm IRN requirements with the Chartered Accountant before configuration."
            error={errors.irnApplicability?.message}
          >
            {(props) => (
              <Select
                {...register("irnApplicability")}
                {...props}
                options={IRN_APPLICABILITY_OPTIONS}
                disabled={busy}
              />
            )}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Export Configuration</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="Export Tax Treatment"
            required
            description="Tax treatment must follow the approved GST and export requirements."
            error={errors.exportTaxTreatment?.message}
          >
            {(props) => (
              <Select
                {...register("exportTaxTreatment")}
                {...props}
                options={EXPORT_TAX_TREATMENT_OPTIONS}
                disabled={busy}
              />
            )}
          </FormField>

          <FormField
            label="LUT Reference"
            required={lutRequired}
            description="Required when LUT Without IGST export treatment is selected."
            error={errors.lutReference?.message}
          >
            {(props) => (
              <Input
                {...register("lutReference", { setValueAs: emptyToNull })}
                {...props}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="LUT Valid From"
            required={lutRequired}
            description="Applicable when a Letter of Undertaking is used."
            error={errors.lutValidFrom?.message}
          >
            {(props) => (
              <Input
                {...register("lutValidFrom", { setValueAs: emptyToNull })}
                {...props}
                type="date"
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="LUT Valid To"
            required={lutRequired}
            description="Must be on or after the LUT start date."
            error={errors.lutValidTo?.message}
          >
            {(props) => (
              <Input
                {...register("lutValidTo", { setValueAs: emptyToNull })}
                {...props}
                type="date"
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
          Save GST / Export Settings
        </Button>
      </div>
    </form>
  );
}
