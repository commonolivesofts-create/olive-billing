import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

import {
  ApiError,
  getSafeErrorMessage,
  getSafeValidationFieldErrors,
} from "../../api/errors";

export function emptyToNull(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  return value.trim() === "" ? null : value;
}

export function isCancelledApiError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === "cancelled";
}

export function isConflictApiError(error: unknown): boolean {
  return (
    error instanceof ApiError && error.kind === "http" && error.status === 409
  );
}

export function handleSettingsMutationError<
  TFormValues extends FieldValues,
  TField extends FieldPath<TFormValues> & string,
>(
  error: unknown,
  approvedFields: Readonly<Record<TField, string>>,
  setError: UseFormSetError<TFormValues>,
): string | null {
  if (isCancelledApiError(error)) {
    return null;
  }

  const fieldErrors = getSafeValidationFieldErrors(error, approvedFields);

  for (const fieldError of fieldErrors) {
    setError(fieldError.field, {
      type: "server",
      message: fieldError.message,
    });
  }

  return getSafeErrorMessage(error);
}
