import { useState } from "react";

import Input, { type InputProps } from "../ui/Input";

interface PasswordInputProps extends Omit<InputProps, "type"> {
  visibilityLabel?: string;
}

export default function PasswordInput({
  className,
  disabled,
  readOnly,
  visibilityLabel = "password",
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex min-w-0 items-stretch gap-2">
      <Input
        {...props}
        type={visible && !readOnly ? "text" : "password"}
        disabled={disabled}
        readOnly={readOnly}
        className={["min-w-0 flex-1", className].filter(Boolean).join(" ")}
      />

      <button
        type="button"
        disabled={disabled || readOnly}
        aria-label={`${visible && !readOnly ? "Hide" : "Show"} ${visibilityLabel}`}
        aria-controls={props.id}
        className="ui-button ui-button-secondary min-h-touch-target min-w-16 shrink-0"
        onClick={() => setVisible((value) => !value)}
      >
        {visible && !readOnly ? "Hide" : "Show"}
      </button>
    </div>
  );
}
