import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import SettingsPage from "../pages/settings/SettingsPage";

afterEach(() => {
  cleanup();
});

describe("Settings page", () => {
  it("renders the approved P03 settings sections", () => {
    render(<SettingsPage />);

    expect(
      screen.getByRole("heading", { name: "Settings", level: 1 }),
    ).toBeInTheDocument();

    const navigation = screen.getByRole("navigation", {
      name: "Settings sections",
    });

    expect(navigation).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Company Profile" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Invoice Settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Bank Details" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "GST / Export" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Email Settings" }),
    ).toBeInTheDocument();
  });

  it("opens Company Profile by default", () => {
    render(<SettingsPage />);

    expect(
      screen.getByRole("button", { name: "Company Profile" }),
    ).toHaveAttribute("aria-current", "page");

    expect(
      screen.getByRole("heading", { name: "Company Profile", level: 2 }),
    ).toBeInTheDocument();
  });

  it("switches between settings sections", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.getByRole("button", { name: "Bank Details" }),
    ).toHaveAttribute("aria-current", "page");

    expect(
      screen.getByRole("heading", { name: "Bank Details", level: 2 }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Company Profile" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("renders all approved Company Profile fields", () => {
    render(<SettingsPage />);

    const fieldLabels = [
      "Legal Name",
      "GST Registration Status",
      "GSTIN",
      "PAN",
      "CIN",
      "Billing Address",
      "State",
      "PIN Code",
      "Country",
      "Email",
      "Phone",
    ];

    for (const label of fieldLabels) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    expect(screen.getByText("Company Logo")).toBeInTheDocument();
    expect(screen.getByText("Authorized Signature")).toBeInTheDocument();
  });

  it("keeps Company Profile fields empty and read-only", () => {
    render(<SettingsPage />);

    const legalName = screen.getByRole("textbox", {
      name: "Legal Name",
    });

    const billingAddress = screen.getByRole("textbox", {
      name: "Billing Address",
    });

    expect(legalName).toHaveValue("");
    expect(legalName).toHaveAttribute("readonly");

    expect(billingAddress).toHaveValue("");
    expect(billingAddress).toHaveAttribute("readonly");

    expect(
      screen.queryByRole("button", { name: /save|update/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Company Profile only when its section is selected", () => {
    render(<SettingsPage />);

    expect(
      screen.getByRole("textbox", { name: "Legal Name" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.queryByRole("textbox", { name: "Legal Name" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Company Profile" }));

    expect(
      screen.getByRole("textbox", { name: "Legal Name" }),
    ).toBeInTheDocument();
  });
});
