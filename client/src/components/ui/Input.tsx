import type { ComponentPropsWithRef } from "react";

export interface InputProps extends Omit<
  ComponentPropsWithRef<"input">,
  "type"
> {
  type?:
    | "text"
    | "email"
    | "password"
    | "number"
    | "tel"
    | "url"
    | "search"
    | "date"
    | "time"
    | "datetime-local";
  numericAlign?: boolean;
}

export default function Input({
  type = "text",
  numericAlign = false,
  className,
  ref,
  ...props
}: InputProps) {
  const inputClassName = [
    "ui-control",
    numericAlign ? "ui-numeric" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <input {...props} ref={ref} type={type} className={inputClassName} />;
}
