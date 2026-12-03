import { useId, type ReactNode } from "react";

export interface FormFieldControlProps {
  id: string;
  required: boolean;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

interface FormFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  description?: string;
  error?: string;
  children: (controlProps: FormFieldControlProps) => ReactNode;
}

export default function FormField({
  id,
  label,
  required = false,
  description,
  error,
  children,
}: FormFieldProps) {
  const generatedId = useId();

  const fieldId = id ?? generatedId;
  const descriptionId = `${fieldId}-description`;
  const errorId = `${fieldId}-error`;

  const describedBy = [
    description ? descriptionId : undefined,
    error ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  const controlProps: FormFieldControlProps = {
    id: fieldId,
    required,
    ...(error ? { "aria-invalid": true as const } : {}),
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
  };

  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className="ui-label">
        {label}

        {required && (
          <span aria-hidden="true" className="ui-required ml-1">
            *
          </span>
        )}
      </label>

      {children(controlProps)}

      {description && (
        <p
          id={descriptionId}
          className="mt-1 break-words text-support text-ink"
        >
          {description}
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="ui-field-error break-words">
          {error}
        </p>
      )}
    </div>
  );
}
