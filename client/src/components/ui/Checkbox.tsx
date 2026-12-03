import { useId, type ComponentPropsWithRef } from "react";

export interface CheckboxProps extends Omit<
  ComponentPropsWithRef<"input">,
  "type" | "children"
> {
  label: string;
  description?: string;
  error?: string;
}

export default function Checkbox({
  id,
  label,
  description,
  error,
  required = false,
  disabled = false,
  className,
  ref,
  "aria-describedby": externalDescription,
  "aria-invalid": externalInvalid,
  ...props
}: CheckboxProps) {
  const generatedId = useId();

  const checkboxId = id ?? generatedId;
  const descriptionId = `${checkboxId}-description`;
  const errorId = `${checkboxId}-error`;

  const describedBy = [
    externalDescription,
    description ? descriptionId : undefined,
    error ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  const checkboxClassName = [
    "size-4 shrink-0 accent-primary",
    "disabled:cursor-not-allowed",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="min-w-0">
      <label
        htmlFor={checkboxId}
        className={[
          "flex min-h-touch-target items-center gap-3",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
      >
        <input
          {...props}
          ref={ref}
          id={checkboxId}
          type="checkbox"
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : externalInvalid}
          aria-describedby={describedBy || undefined}
          className={checkboxClassName}
        />

        <span className="min-w-0 break-words text-label text-ink">
          {label}

          {required && (
            <span aria-hidden="true" className="ui-required ml-1">
              *
            </span>
          )}
        </span>
      </label>

      {description && (
        <p id={descriptionId} className="break-words text-support text-ink">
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
