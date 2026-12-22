import { useEffect, useId, useState, type ChangeEvent } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { useWatch } from "react-hook-form";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  companySettingsSchema,
  type CompanySettings,
} from "../../api/settings.schemas";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import Textarea from "../../components/ui/Textarea";
import {
  useCompanySettingsQuery,
  useUpdateCompanySettingsMutation,
  useUploadCompanyLogoMutation,
  useUploadCompanySignatureMutation,
} from "../../hooks/useSettings";
import useValidatedForm from "../../hooks/useValidatedForm";

import SettingsFeedback from "./SettingsFeedback";
import {
  emptyToNull,
  handleSettingsMutationError,
  isCancelledApiError,
} from "./settingsHelpers";

const DEFAULT_COMPANY_VALUES: CompanySettings = {
  legalName: "",
  billingAddress: "",
  state: "",
  pin: "",
  country: "IN",
  gstRegistrationStatus: "REGISTERED",
  gstin: null,
  pan: null,
  cin: null,
  email: "",
  phone: null,
  logoAssetId: null,
  signatureAssetId: null,
};

const GST_STATUS_OPTIONS = [
  { value: "REGISTERED", label: "Registered" },
  { value: "UNREGISTERED", label: "Unregistered" },
] as const;

const APPROVED_COMPANY_FIELDS: Readonly<Record<keyof CompanySettings, string>> =
  {
    legalName: "Enter a valid legal name.",
    billingAddress: "Enter a valid billing address.",
    state: "Enter a valid state.",
    pin: "Enter a valid PIN code.",
    country: "Enter a 2-letter uppercase country code.",
    gstRegistrationStatus: "Select a valid GST registration status.",
    gstin: "Enter a valid 15-character GSTIN.",
    pan: "Enter a valid 10-character PAN.",
    cin: "Enter a valid CIN.",
    email: "Enter a valid email address.",
    phone: "Enter a valid phone number.",
    logoAssetId: "Upload a valid company logo before saving.",
    signatureAssetId: "Upload a valid authorized signature before saving.",
  };

interface AssetUploadCardProps {
  title: string;
  uploadLabel: string;
  removeLabel: string;
  emptyText: string;
  assetId: string | null;
  assetUrl: string | null;
  uploading: boolean;
  disabled: boolean;
  errorMessage: string | null;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
}

function AssetUploadCard({
  title,
  uploadLabel,
  removeLabel,
  emptyText,
  assetId,
  assetUrl,
  uploading,
  disabled,
  errorMessage,
  onFileSelected,
  onRemove,
}: AssetUploadCardProps) {
  const inputId = useId();
  const previewUrl =
    assetUrl ?? (assetId ? `/api/v1/settings/assets/${assetId}` : null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file) {
      onFileSelected(file);
    }
  }

  return (
    <div>
      <p className="ui-label">{title}</p>

      <div className="mt-2 space-y-3 rounded-control border border-dashed border-border p-4 text-center">
        {previewUrl ? (
          <div className="space-y-3">
            <img
              src={previewUrl}
              alt={`${title} preview`}
              className="mx-auto max-h-24 rounded-control border border-border bg-surface object-contain p-1"
            />

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="secondary"
                disabled={disabled || uploading}
                onClick={onRemove}
              >
                {removeLabel}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-support text-muted">{emptyText}</p>
        )}

        <div>
          <label
            htmlFor={inputId}
            className="block text-support font-medium text-ink"
          >
            {uploadLabel}
          </label>

          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg"
            disabled={disabled || uploading}
            onChange={handleChange}
            className="mt-2 block w-full text-support text-muted file:mr-3 file:rounded-control file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-label file:font-medium file:text-ink"
          />

          <p className="mt-1 text-support text-muted">
            PNG or JPEG, 2 MiB maximum.
          </p>
        </div>

        {uploading && (
          <p role="status" className="text-support text-primary">
            Uploading...
          </p>
        )}

        {errorMessage && (
          <p role="alert" className="ui-field-error">
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}

export default function CompanyProfileSection() {
  const companyQuery = useCompanySettingsQuery();
  const updateMutation = useUpdateCompanySettingsMutation();
  const uploadLogoMutation = useUploadCompanyLogoMutation();
  const uploadSignatureMutation = useUploadCompanySignatureMutation();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [uploadedLogo, setUploadedLogo] = useState<{
    id: string;
    url: string;
  } | null>(null);
  const [uploadedSignature, setUploadedSignature] = useState<{
    id: string;
    url: string;
  } | null>(null);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [signatureUploadError, setSignatureUploadError] = useState<
    string | null
  >(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<CompanySettings>({
      resolver: zodResolver(companySettingsSchema),
      defaultValues: DEFAULT_COMPANY_VALUES,
    });

  const {
    control,
    register,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = form;

  const gstStatus = useWatch({
    control,
    name: "gstRegistrationStatus",
  });
  const logoAssetId = useWatch({
    control,
    name: "logoAssetId",
  });
  const signatureAssetId = useWatch({
    control,
    name: "signatureAssetId",
  });

  useEffect(() => {
    if (!companyQuery.data) {
      return;
    }

    reset(companyQuery.data.company ?? DEFAULT_COMPANY_VALUES);
  }, [companyQuery.data, reset]);

  const logoPreviewUrl =
    logoAssetId && uploadedLogo?.id === logoAssetId ? uploadedLogo.url : null;
  const signaturePreviewUrl =
    signatureAssetId && uploadedSignature?.id === signatureAssetId
      ? uploadedSignature.url
      : null;

  const busy =
    isProcessing ||
    updateMutation.isPending ||
    uploadLogoMutation.isPending ||
    uploadSignatureMutation.isPending;

  async function handleAssetUpload(kind: "logo" | "signature", file: File) {
    const generation = getSessionGeneration();
    const isLogo = kind === "logo";

    setSuccessMessage(null);
    if (isLogo) {
      setLogoUploadError(null);
    } else {
      setSignatureUploadError(null);
    }

    try {
      const response = isLogo
        ? await uploadLogoMutation.mutateAsync(file)
        : await uploadSignatureMutation.mutateAsync(file);

      if (generation !== getSessionGeneration()) {
        return;
      }

      const { id, url } = response.data.asset;
      if (isLogo) {
        setUploadedLogo({ id, url });
        setValue("logoAssetId", id, { shouldDirty: true });
      } else {
        setUploadedSignature({ id, url });
        setValue("signatureAssetId", id, { shouldDirty: true });
      }
    } catch (error) {
      if (generation !== getSessionGeneration() || isCancelledApiError(error)) {
        return;
      }

      const message = getSafeErrorMessage(error);
      if (isLogo) {
        setLogoUploadError(message);
      } else {
        setSignatureUploadError(message);
      }
    }
  }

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

        reset(response.data.company);
        setSuccessMessage("Company profile saved.");
      } catch (error) {
        if (generation !== getSessionGeneration()) {
          return;
        }

        setSubmissionError(
          handleSettingsMutationError(error, APPROVED_COMPANY_FIELDS, setError),
        );
      }
    },
    () => {
      setSuccessMessage(null);
      setSubmissionError(null);
    },
  );

  if (companyQuery.isPending) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Company Profile
          </h2>
          <p className="mt-1 text-support text-muted">
            Company information used for billing and business documents.
          </p>
        </div>

        <LoadingState title="Loading company profile..." />
      </div>
    );
  }

  if (companyQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Company Profile
          </h2>
          <p className="mt-1 text-support text-muted">
            Company information used for billing and business documents.
          </p>
        </div>

        <ErrorState
          title="Unable to load company profile"
          description={getSafeErrorMessage(companyQuery.error)}
          onRetry={() => {
            void companyQuery.refetch();
          }}
          retrying={companyQuery.isFetching}
        />
      </div>
    );
  }

  const unconfiguredNotice =
    companyQuery.data.company === null
      ? "Company profile has not been configured yet. Complete the required fields and save."
      : null;

  return (
    <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Company Profile
        </h2>
        <p className="mt-1 text-support text-muted">
          Company information used for billing and business documents.
        </p>
      </div>

      <SettingsFeedback
        noticeMessage={unconfiguredNotice}
        successMessage={successMessage}
        errorMessage={submissionError}
      />

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Business Identity</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="Legal Name"
            required
            error={errors.legalName?.message}
          >
            {(props) => (
              <Input {...register("legalName")} {...props} readOnly={busy} />
            )}
          </FormField>

          <FormField
            label="GST Registration Status"
            required
            description="Select whether the business is GST registered."
            error={errors.gstRegistrationStatus?.message}
          >
            {(props) => (
              <Select
                {...register("gstRegistrationStatus")}
                {...props}
                options={GST_STATUS_OPTIONS}
                disabled={busy}
              />
            )}
          </FormField>

          <FormField
            label="GSTIN"
            required={gstStatus === "REGISTERED"}
            error={errors.gstin?.message}
          >
            {(props) => (
              <Input
                {...register("gstin", { setValueAs: emptyToNull })}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField label="PAN" error={errors.pan?.message}>
            {(props) => (
              <Input
                {...register("pan", { setValueAs: emptyToNull })}
                {...props}
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField label="CIN" error={errors.cin?.message}>
            {(props) => (
              <Input
                {...register("cin", { setValueAs: emptyToNull })}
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
        <h3 className="font-semibold text-ink">Registered Address</h3>

        <div className="mt-4 space-y-4">
          <FormField
            label="Billing Address"
            required
            error={errors.billingAddress?.message}
          >
            {(props) => (
              <Textarea
                {...register("billingAddress")}
                {...props}
                rows={3}
                readOnly={busy}
              />
            )}
          </FormField>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FormField label="State" required error={errors.state?.message}>
              {(props) => (
                <Input {...register("state")} {...props} readOnly={busy} />
              )}
            </FormField>

            <FormField label="PIN Code" required error={errors.pin?.message}>
              {(props) => (
                <Input {...register("pin")} {...props} readOnly={busy} />
              )}
            </FormField>

            <FormField
              label="Country"
              required
              description="Two-letter ISO code (e.g. IN)."
              error={errors.country?.message}
            >
              {(props) => (
                <Input
                  {...register("country")}
                  {...props}
                  autoCapitalize="characters"
                  spellCheck={false}
                  readOnly={busy}
                />
              )}
            </FormField>
          </div>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Contact Information</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Email" required error={errors.email?.message}>
            {(props) => (
              <Input
                {...register("email")}
                {...props}
                type="email"
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField label="Phone" error={errors.phone?.message}>
            {(props) => (
              <Input
                {...register("phone", { setValueAs: emptyToNull })}
                {...props}
                type="tel"
                readOnly={busy}
              />
            )}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Branding</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <AssetUploadCard
            title="Company Logo"
            uploadLabel="Upload Company Logo"
            removeLabel="Remove Company Logo"
            emptyText="No company logo uploaded."
            assetId={logoAssetId}
            assetUrl={logoPreviewUrl}
            uploading={uploadLogoMutation.isPending}
            disabled={busy}
            errorMessage={
              logoUploadError ?? errors.logoAssetId?.message ?? null
            }
            onFileSelected={(file) => {
              void handleAssetUpload("logo", file);
            }}
            onRemove={() => {
              setLogoUploadError(null);
              setUploadedLogo(null);
              setValue("logoAssetId", null, { shouldDirty: true });
            }}
          />

          <AssetUploadCard
            title="Authorized Signature"
            uploadLabel="Upload Authorized Signature"
            removeLabel="Remove Authorized Signature"
            emptyText="No authorized signature uploaded."
            assetId={signatureAssetId}
            assetUrl={signaturePreviewUrl}
            uploading={uploadSignatureMutation.isPending}
            disabled={busy}
            errorMessage={
              signatureUploadError ?? errors.signatureAssetId?.message ?? null
            }
            onFileSelected={(file) => {
              void handleAssetUpload("signature", file);
            }}
            onRemove={() => {
              setSignatureUploadError(null);
              setUploadedSignature(null);
              setValue("signatureAssetId", null, { shouldDirty: true });
            }}
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="submit"
          loading={isProcessing || updateMutation.isPending}
          loadingText="Saving..."
          disabled={busy}
        >
          Save Company Profile
        </Button>
      </div>
    </form>
  );
}
