import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { loginRequestSchema, type LoginRequest } from "../../api/auth.schemas";

import {
  getSafeErrorMessage,
  getSafeValidationFieldErrors,
} from "../../api/errors";

import { useAuth } from "../../auth/useAuth";

import AuthScreen from "../../components/auth/AuthScreen";
import PasswordInput from "../../components/auth/PasswordInput";

import Button from "../../components/ui/Button";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";

import useValidatedForm from "../../hooks/useValidatedForm";

export default function LoginPage() {
  const { login, operation } = useAuth();

  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<LoginRequest>({
      resolver: zodResolver(loginRequestSchema),
      defaultValues: {
        email: "",
        password: "",
      },
    });

  const {
    register,
    setError,
    resetField,
    formState: { errors },
  } = form;

  const busy = isProcessing || operation !== null;

  const submit = createSubmitHandler(
    async (credentials) => {
      setSubmissionError(null);

      try {
        await login(credentials);
      } catch (error) {
        const fieldErrors = getSafeValidationFieldErrors(error, {
          email: "Enter a valid email address.",
          password: "Enter your password.",
        });

        for (const fieldError of fieldErrors) {
          setError(fieldError.field, {
            type: "server",
            message: fieldError.message,
          });
        }

        setSubmissionError(getSafeErrorMessage(error));
      } finally {
        resetField("password");
      }
    },
    () => {
      setSubmissionError(null);
    },
  );

  return (
    <AuthScreen
      title="Sign in"
      description="Enter your credentials to access your account."
    >
      <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-5">
        {submissionError && (
          <div
            role="alert"
            className="rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
          >
            {submissionError}
          </div>
        )}

        <FormField label="Email address" required error={errors.email?.message}>
          {(controlProps) => (
            <Input
              {...register("email")}
              {...controlProps}
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              readOnly={busy}
              placeholder="Enter your email address"
            />
          )}
        </FormField>

        <FormField label="Password" required error={errors.password?.message}>
          {(controlProps) => (
            <PasswordInput
              {...register("password")}
              {...controlProps}
              autoComplete="current-password"
              readOnly={busy}
              placeholder="Enter your password"
            />
          )}
        </FormField>

        <Button
          type="submit"
          fullWidth
          loading={isProcessing || operation === "login"}
          loadingText="Signing in..."
          disabled={busy}
        >
          Sign in
        </Button>
      </form>
    </AuthScreen>
  );
}
