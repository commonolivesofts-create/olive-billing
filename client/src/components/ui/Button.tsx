import type { ComponentPropsWithRef, ReactNode } from "react";

export interface ButtonProps extends Omit<
  ComponentPropsWithRef<"button">,
  "children"
> {
  children: ReactNode;
  variant?: "primary" | "secondary";
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
}

export default function Button({
  children,
  variant = "primary",
  type = "button",
  loading = false,
  loadingText = "Processing...",
  disabled = false,
  fullWidth = false,
  className,
  ref,
  "aria-busy": externalBusy,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const buttonClassName = [
    "ui-button",
    variant === "primary" ? "ui-button-primary" : "ui-button-secondary",
    fullWidth ? "w-full" : "",
    loading ? "cursor-wait" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? true : externalBusy}
      className={buttonClassName}
    >
      {loading ? (
        <>
          <span
            aria-hidden="true"
            className="size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
          />

          <span>{loadingText}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
