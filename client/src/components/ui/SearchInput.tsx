import { useId, useRef } from "react";
import Input from "./Input";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export default function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  label = "Search",
  disabled = false,
  className = "",
}: SearchInputProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  function clearSearch() {
    if (disabled) return;

    onChange("");
    inputRef.current?.focus();
  }

  return (
    <div
      className={["relative min-w-0 w-full", className]
        .filter(Boolean)
        .join(" ")}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>

      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-y-0",
          "left-3 flex items-center text-muted",
        ].join(" ")}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
      </span>

      <Input
        ref={inputRef}
        id={inputId}
        type="search"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        className={[
          "pl-9! pr-12!",
          "[&::-webkit-search-cancel-button]:appearance-none",
        ].join(" ")}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            clearSearch();
          }
        }}
      />

      {value.length > 0 && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          disabled={disabled}
          onClick={clearSearch}
          className={[
            "absolute inset-y-0 right-0",
            "flex w-control items-center justify-center",
            "rounded-control text-muted",
            "hover:text-ink disabled:opacity-50",
            "max-md:w-touch-target",
          ].join(" ")}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}
