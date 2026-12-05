import type { ComponentPropsWithRef } from "react";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SelectProps extends Omit<
  ComponentPropsWithRef<"select">,
  "children" | "multiple" | "size"
> {
  options: readonly SelectOption[];
  placeholder?: string;
}

export default function Select({
  options,
  placeholder = "Select an option",
  className,
  ref,
  value,
  defaultValue,
  required = false,
  ...props
}: SelectProps) {
  const selectClassName = ["ui-control", className].filter(Boolean).join(" ");

  return (
    <select
      {...props}
      ref={ref}
      required={required}
      value={value}
      defaultValue={value === undefined ? (defaultValue ?? "") : undefined}
      className={selectClassName}
    >
      <option value="" disabled={required}>
        {placeholder}
      </option>

      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}
