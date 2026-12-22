import { useEffect, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  emailSettingsInputSchema,
  testEmailRequestSchema,
  type EmailSettingsInput,
  type TestEmailRequest,
} from "../../api/settings.schemas";
import PasswordInput from "../../components/auth/PasswordInput";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import {
  useEmailSettingsQuery,
  useSendTestEmailMutation,
  useUpdateEmailSettingsMutation,
} from "../../hooks/useSettings";
import useValidatedForm from "../../hooks/useValidatedForm";

import SettingsFeedback from "./SettingsFeedback";
import { handleSettingsMutationError } from "./settingsHelpers";

const DEFAULT_EMAIL_VALUES: EmailSettingsInput = {
  host: "",
  port: 587,
  encryption: "STARTTLS",
  username: "",
  password: undefined,
  fromName: "",
  fromEmail: "",
};

const ENCRYPTION_OPTIONS = [
  { value: "STARTTLS", label: "STARTTLS" },
  { value: "TLS", label: "TLS" },
] as const;

const APPROVED_EMAIL_FIELDS: Readonly<
  Record<keyof EmailSettingsInput, string>
> = {
  host: "Enter a valid SMTP host.",
  port: "Enter a valid SMTP port (1 to 65535).",
  encryption: "Select a valid encryption option.",
  username: "Enter a valid SMTP username.",
  password: "Enter a valid SMTP password.",
  fromName: "Enter a valid sender name.",
  fromEmail: "Enter a valid sender email address.",
};

const APPROVED_TEST_EMAIL_FIELDS: Readonly<
  Record<keyof TestEmailRequest, string>
> = {
  recipient: "Enter a valid recipient email address.",
};

function parsePortInput(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function emptyPasswordToUndefined(value: unknown): string | undefined {
  if (typeof value !== "string" || value === "") {
    return undefined;
  }

  return value;
}

export default function EmailSettingsSection() {
  const emailQuery = useEmailSettingsQuery();
  const updateMutation = useUpdateEmailSettingsMutation();
  const testEmailMutation = useSendTestEmailMutation();

  const [smtpSuccess, setSmtpSuccess] = useState<string | null>(null);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const {
    form: smtpForm,
    isProcessing: isSmtpProcessing,
    createSubmitHandler: createSmtpSubmitHandler,
  } = useValidatedForm<EmailSettingsInput>({
    resolver: zodResolver(emailSettingsInputSchema),
    defaultValues: DEFAULT_EMAIL_VALUES,
  });

  const {
    form: testForm,
    isProcessing: isTestProcessing,
    createSubmitHandler: createTestSubmitHandler,
  } = useValidatedForm<TestEmailRequest>({
    resolver: zodResolver(testEmailRequestSchema),
    defaultValues: {
      recipient: "",
    },
  });

  const {
    register: registerSmtp,
    reset: resetSmtp,
    setError: setSmtpFieldError,
    formState: { errors: smtpErrors },
  } = smtpForm;

  const {
    register: registerTest,
    setError: setTestFieldError,
    formState: { errors: testErrors },
  } = testForm;

  useEffect(() => {
    if (!emailQuery.data) {
      return;
    }

    const saved = emailQuery.data.email;
    if (saved) {
      resetSmtp({
        host: saved.host,
        port: saved.port,
        encryption: saved.encryption,
        username: saved.username,
        password: "",
        fromName: saved.fromName,
        fromEmail: saved.fromEmail,
      });
    } else {
      resetSmtp(DEFAULT_EMAIL_VALUES);
    }
  }, [emailQuery.data, resetSmtp]);

  const smtpBusy = isSmtpProcessing || updateMutation.isPending;
  const testBusy = isTestProcessing || testEmailMutation.isPending;
  const anyBusy = smtpBusy || testBusy;

  const submitSmtp = createSmtpSubmitHandler(
    async (values) => {
      const generation = getSessionGeneration();
      setSmtpSuccess(null);
      setSmtpError(null);

      try {
        const response = await updateMutation.mutateAsync(values);

        if (generation !== getSessionGeneration()) {
          return;
        }

        const saved = response.data.email;
        resetSmtp({
          host: saved.host,
          port: saved.port,
          encryption: saved.encryption,
          username: saved.username,
          password: "",
          fromName: saved.fromName,
          fromEmail: saved.fromEmail,
        });
        setSmtpSuccess("Email settings saved.");
      } catch (error) {
        if (generation !== getSessionGeneration()) {
          return;
        }

        setSmtpError(
          handleSettingsMutationError(
            error,
            APPROVED_EMAIL_FIELDS,
            setSmtpFieldError,
          ),
        );
      }
    },
    () => {
      setSmtpSuccess(null);
      setSmtpError(null);
    },
  );

  const submitTestEmail = createTestSubmitHandler(
    async (values) => {
      const generation = getSessionGeneration();
      setTestSuccess(null);
      setTestError(null);

      try {
        await testEmailMutation.mutateAsync(values);

        if (generation !== getSessionGeneration()) {
          return;
        }

        setTestSuccess("Test email was accepted by the SMTP server.");
      } catch (error) {
        if (generation !== getSessionGeneration()) {
          return;
        }

        setTestError(
          handleSettingsMutationError(
            error,
            APPROVED_TEST_EMAIL_FIELDS,
            setTestFieldError,
          ),
        );
      }
    },
    () => {
      setTestSuccess(null);
      setTestError(null);
    },
  );

  if (emailQuery.isPending) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Email Settings
          </h2>
          <p className="mt-1 text-support text-muted">
            SMTP connection and sender information for invoice emails.
          </p>
        </div>

        <LoadingState title="Loading email settings..." />
      </div>
    );
  }

  if (emailQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Email Settings
          </h2>
          <p className="mt-1 text-support text-muted">
            SMTP connection and sender information for invoice emails.
          </p>
        </div>

        <ErrorState
          title="Unable to load email settings"
          description={getSafeErrorMessage(emailQuery.error)}
          onRetry={() => {
            void emailQuery.refetch();
          }}
          retrying={emailQuery.isFetching}
        />
      </div>
    );
  }

  const savedEmail = emailQuery.data.email;
  const hasSavedPassword = savedEmail?.hasPassword ?? false;
  const unconfiguredNotice =
    savedEmail === null
      ? "Email settings have not been configured yet. Save SMTP settings before sending a test email."
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Email Settings
        </h2>
        <p className="mt-1 text-support text-muted">
          SMTP connection and sender information for invoice emails.
        </p>
      </div>

      <SettingsFeedback
        noticeMessage={unconfiguredNotice}
        successMessage={smtpSuccess}
        errorMessage={smtpError}
      />

      <form
        noValidate
        onSubmit={submitSmtp}
        aria-busy={smtpBusy}
        className="space-y-6"
      >
        <div className="rounded-control border border-border p-4 sm:p-5">
          <h3 className="font-semibold text-ink">SMTP Configuration</h3>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField label="Host" required error={smtpErrors.host?.message}>
              {(props) => (
                <Input
                  {...registerSmtp("host")}
                  {...props}
                  spellCheck={false}
                  readOnly={anyBusy}
                />
              )}
            </FormField>

            <FormField label="Port" required error={smtpErrors.port?.message}>
              {(props) => (
                <Input
                  {...registerSmtp("port", { setValueAs: parsePortInput })}
                  {...props}
                  type="number"
                  numericAlign
                  min={1}
                  max={65535}
                  step={1}
                  readOnly={anyBusy}
                />
              )}
            </FormField>

            <FormField
              label="Encryption"
              required
              description="Supported by the current backend: STARTTLS or TLS."
              error={smtpErrors.encryption?.message}
            >
              {(props) => (
                <Select
                  {...registerSmtp("encryption")}
                  {...props}
                  options={ENCRYPTION_OPTIONS}
                  disabled={anyBusy}
                />
              )}
            </FormField>

            <FormField
              label="Username"
              required
              error={smtpErrors.username?.message}
            >
              {(props) => (
                <Input
                  {...registerSmtp("username")}
                  {...props}
                  spellCheck={false}
                  readOnly={anyBusy}
                />
              )}
            </FormField>

            <FormField
              label="Password"
              description={
                hasSavedPassword
                  ? "A password is saved on the server. Leave blank to keep the existing password."
                  : "Enter the SMTP password. Stored encrypted and never displayed again."
              }
              error={smtpErrors.password?.message}
            >
              {(props) => (
                <PasswordInput
                  {...registerSmtp("password", {
                    setValueAs: emptyPasswordToUndefined,
                  })}
                  {...props}
                  visibilityLabel="SMTP password"
                  autoComplete="new-password"
                  placeholder={
                    hasSavedPassword
                      ? "Leave blank to keep saved password"
                      : "Enter SMTP password"
                  }
                  readOnly={anyBusy}
                />
              )}
            </FormField>
          </div>
        </div>

        <div className="rounded-control border border-border p-4 sm:p-5">
          <h3 className="font-semibold text-ink">Sender Information</h3>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              label="From Name"
              required
              error={smtpErrors.fromName?.message}
            >
              {(props) => (
                <Input
                  {...registerSmtp("fromName")}
                  {...props}
                  readOnly={anyBusy}
                />
              )}
            </FormField>

            <FormField
              label="From Email"
              required
              error={smtpErrors.fromEmail?.message}
            >
              {(props) => (
                <Input
                  {...registerSmtp("fromEmail")}
                  {...props}
                  type="email"
                  readOnly={anyBusy}
                />
              )}
            </FormField>
          </div>
        </div>

        <div className="flex justify-end border-t border-border pt-4">
          <Button
            type="submit"
            loading={smtpBusy}
            loadingText="Saving..."
            disabled={anyBusy}
          >
            Save Email Settings
          </Button>
        </div>
      </form>

      <form
        noValidate
        onSubmit={submitTestEmail}
        aria-busy={testBusy}
        className="space-y-4 rounded-control border border-border p-4 sm:p-5"
      >
        <div>
          <h3 className="font-semibold text-ink">Test Email</h3>
          <p className="mt-1 text-support text-muted">
            Sends a test email using the saved SMTP settings.
          </p>
        </div>

        <SettingsFeedback
          successMessage={testSuccess}
          errorMessage={testError}
        />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <FormField
              label="Test Recipient"
              required
              error={testErrors.recipient?.message}
            >
              {(props) => (
                <Input
                  {...registerTest("recipient")}
                  {...props}
                  type="email"
                  readOnly={anyBusy}
                />
              )}
            </FormField>
          </div>

          <Button
            type="submit"
            variant="secondary"
            loading={testBusy}
            loadingText="Sending..."
            disabled={anyBusy}
          >
            Send Test Email
          </Button>
        </div>
      </form>
    </div>
  );
}
