import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import useDebounce from "../hooks/useDebounce";

afterEach(() => {
  vi.useRealTimers();
});

describe("useDebounce", () => {
  it("returns the initial value immediately", () => {
    const { result } = renderHook(() => useDebounce("initial"));

    expect(result.current).toBe("initial");
  });

  it("delays updates until the configured interval", () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: "initial" } },
    );

    rerender({ value: "updated" });

    act(() => {
      vi.advanceTimersByTime(299);
    });

    expect(result.current).toBe("initial");

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(result.current).toBe("updated");
  });

  it("cancels intermediate updates during rapid typing", () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: "" } },
    );

    rerender({ value: "a" });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    rerender({ value: "ab" });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    rerender({ value: "abc" });

    act(() => {
      vi.advanceTimersByTime(299);
    });

    expect(result.current).toBe("");

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(result.current).toBe("abc");
  });

  it("clears pending timers on unmount", () => {
    vi.useFakeTimers();

    const { rerender, unmount } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: "initial" } },
    );

    rerender({ value: "updated" });

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
