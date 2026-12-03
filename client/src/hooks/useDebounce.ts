import { useEffect, useState } from "react";

export default function useDebounce<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 300;

    const timer = window.setTimeout(() => {
      setDebouncedValue(() => value);
    }, safeDelay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}
