import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ConfirmDialog from "../components/ui/ConfirmDialog";

describe("ConfirmDialog", () => {
  const props = {
    open: true,
    title: "Confirm action",
    message: "Continue with this action?",
  };

  it("cancels without submitting", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog {...props} onConfirm={onConfirm} onClose={onClose} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms successfully", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <ConfirmDialog {...props} onConfirm={onConfirm} onClose={onClose} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows a safe error and allows retry", async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new Error("Internal fixture"))
      .mockResolvedValueOnce(undefined);

    const onClose = vi.fn();

    render(
      <ConfirmDialog {...props} onConfirm={onConfirm} onClose={onClose} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to complete the action. Please try again.",
    );

    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("blocks confirmation and cancellation while busy", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        {...props}
        loading
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Processing..." }),
    ).toBeDisabled();

    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
