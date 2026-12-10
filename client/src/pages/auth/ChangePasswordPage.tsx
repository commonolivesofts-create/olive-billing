import { useState } from "react";

import { Link } from "react-router";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { changePasswordRequestSchema } from "../../api/auth.schemas";

import {
  getSafeErrorMessage,
  getSafeValidationFieldErrors,
} from "../../api/errors";

import { ROUTE_PATHS } from "../../app/routePaths";
import { useAuth } from "../../auth/useAuth";

import PasswordInput from "../../components/auth/PasswordInput";
import Button from "../../components/ui/Button";
import FormField from "../../components/ui/FormField";

import useValidatedForm from "../../hooks/useValidatedForm";

const formSchema = changePasswordRequestSchema
  .extend({
    confirmPassword: z.string().min(1, {
      message: "Confirm your new password.",
    }),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type PasswordFormValues = z.infer<typeof formSchema>;

export default function ChangePasswordPage() {
  const { changePassword, operation } = useAuth();

  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<PasswordFormValues>({
      resolver: zodResolver(formSchema),
      defaultValues: {
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      },
    });

  const {
    register,
    reset,
    setError,
    formState: { errors },
  } = form;

  const busy = isProcessing || operation !== null;

  const submit = createSubmitHandler(
    async (values) => {
      setSubmissionError(null);

      try {
        await changePassword({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        });

        reset();
      } catch (error) {
        reset();

        if (
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          "code" in error &&
          error.status === 401 &&
          error.code === "INVALID_CREDENTIALS"
        ) {
          setError("currentPassword", {
            type: "server",
            message: "Check your current password.",
          });
          return;
        }

        const fieldErrors = getSafeValidationFieldErrors(error, {
          currentPassword: "Check your current password.",
          newPassword: "Enter a password that meets the requirements.",
        });

        for (const fieldError of fieldErrors) {
          setError(fieldError.field, {
            type: "server",
            message: fieldError.message,
          });
        }

        setSubmissionError(getSafeErrorMessage(error));
      }
    },
    () => {
      setSubmissionError(null);
    },
  );

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb" className="mb-2 text-label text-muted">
          <Link to={ROUTE_PATHS.HOME} className="text-primary hover:underline">
            Dashboard
          </Link>

          <span aria-hidden="true"> / </span>

          <span aria-current="page">Change password</span>
        </nav>

        <h1 className="ui-page-title">Change password</h1>

        <p className="mt-1 text-input text-muted">
          Update the password for your account.
        </p>
      </div>

      <section
        aria-labelledby="password-settings-title"
        className="ui-panel w-full max-w-xl p-6"
      >
        <h2 id="password-settings-title" className="ui-section-title">
          Password settings
        </h2>

        <p className="mt-2 text-label text-muted">
          After changing your password, you will need to sign in again.
        </p>

        <form
          noValidate
          onSubmit={submit}
          aria-busy={busy}
          className="mt-6 space-y-5"
        >
          {submissionError && (
            <div
              role="alert"
              className="rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
            >
              {submissionError}
            </div>
          )}

          <FormField
            label="Current password"
            required
            error={errors.currentPassword?.message}
          >
            {(controlProps) => (
              <PasswordInput
                {...register("currentPassword")}
                {...controlProps}
                visibilityLabel="current password"
                autoComplete="current-password"
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="New password"
            required
            description="Use 15 to 128 characters. Spaces and special characters are allowed."
            error={errors.newPassword?.message}
          >
            {(controlProps) => (
              <PasswordInput
                {...register("newPassword")}
                {...controlProps}
                visibilityLabel="new password"
                autoComplete="new-password"
                readOnly={busy}
              />
            )}
          </FormField>

          <FormField
            label="Confirm new password"
            required
            error={errors.confirmPassword?.message}
          >
            {(controlProps) => (
              <PasswordInput
                {...register("confirmPassword")}
                {...controlProps}
                visibilityLabel="password confirmation"
                autoComplete="new-password"
                readOnly={busy}
              />
            )}
          </FormField>

          <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
            {!busy && (
              <Link
                to={ROUTE_PATHS.HOME}
                className="ui-button ui-button-secondary"
              >
                Cancel
              </Link>
            )}

            <Button
              type="submit"
              loading={isProcessing || operation === "change-password"}
              loadingText="Updating..."
              disabled={busy}
            >
              Change password
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
