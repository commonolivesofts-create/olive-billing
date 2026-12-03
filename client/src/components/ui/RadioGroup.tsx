import {
  useId,
  type ChangeEventHandler,
  type FocusEventHandler,
  type Ref,
} from "react";

export interface RadioOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface RadioGroupProps {
  id?: string;
  name: string;
  label: string;
  options: readonly RadioOption[];
  value?: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  description?: string;
  error?: string;
  orientation?: "horizontal" | "vertical";
  onChange?: ChangeEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  ref?: Ref<HTMLInputElement>;
}

export default function RadioGroup({
  id,
  name,
  label,
  options,
  value,
  defaultValue,
  required = false,
  disabled = false,
  description,
  error,
  orientation = "vertical",
  onChange,
  onBlur,
  ref,
}: RadioGroupProps) {
  const generatedId = useId();

  const groupId = id ?? generatedId;
  const descriptionId = `${groupId}-description`;
  const errorId = `${groupId}-error`;

  const describedBy = [
    description ? descriptionId : undefined,
    error ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  const firstEnabledIndex = options.findIndex((option) => !option.disabled);

  const isControlled = value !== undefined;

  return (
    <fieldset
      id={groupId}
      disabled={disabled}
      aria-describedby={describedBy || undefined}
      className="min-w-0 border-0 p-0"
    >
      <legend className="ui-label">
        {label}

        {required && (
          <span aria-hidden="true" className="ui-required ml-1">
            *
          </span>
        )}
      </legend>

      <div
        className={
          orientation === "horizontal"
            ? "flex flex-wrap items-center gap-x-6"
            : "flex flex-col"
        }
      >
        {options.map((option, index) => {
          const optionId = `${groupId}-option-${index}`;
          const optionDisabled = disabled || Boolean(option.disabled);

          return (
            <label
              key={option.value}
              htmlFor={optionId}
              className={[
                "flex min-h-touch-target min-w-0 items-center gap-3",
                optionDisabled ? "cursor-not-allowed" : "cursor-pointer",
              ].join(" ")}
            >
              <input
                ref={index === firstEnabledIndex && !disabled ? ref : undefined}
                id={optionId}
                type="radio"
                name={name}
                value={option.value}
                checked={isControlled ? value === option.value : undefined}
                defaultChecked={
                  !isControlled ? defaultValue === option.value : undefined
                }
                required={required}
                disabled={optionDisabled}
                onChange={onChange}
                onBlur={onBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy || undefined}
                className="size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
              />

              <span className="min-w-0 break-words text-label text-ink">
                {option.label}
              </span>
            </label>
          );
        })}
      </div>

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
    </fieldset>
  );
}
