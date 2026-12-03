import type { ComponentPropsWithRef } from "react";

export interface TextareaProps extends ComponentPropsWithRef<"textarea"> {}

export default function Textarea({
  rows = 3,
  className,
  ref,
  ...props
}: TextareaProps) {
  const textareaClassName = ["ui-control", "resize-y", className]
    .filter(Boolean)
    .join(" ");

  return (
    <textarea {...props} ref={ref} rows={rows} className={textareaClassName} />
  );
}
