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

  it("renders all approved Invoice Settings fields", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.getByRole("heading", { name: "Invoice Settings", level: 2 }),
    ).toBeInTheDocument();

    const fieldLabels = [
      "Financial Year",
      "Invoice Prefix",
      "Starting Number",
      "Padding",
      "Credit Note Prefix",
      "Debit Note Prefix",
      "Due Days",
      "Currency",
      "Terms",
      "Notes",
    ];

    for (const label of fieldLabels) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }
  });

  it("keeps Invoice Settings empty and read-only", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    const fieldLabels = [
      "Financial Year",
      "Invoice Prefix",
      "Starting Number",
      "Padding",
      "Credit Note Prefix",
      "Debit Note Prefix",
      "Due Days",
      "Currency",
      "Terms",
      "Notes",
    ];

    for (const label of fieldLabels) {
      const field = screen.getByRole("textbox", { name: label });

      expect(field).toHaveValue("");
      expect(field).toHaveAttribute("readonly");
    }

    expect(
      screen.queryByRole("button", { name: /save|update/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Invoice Settings only when its section is selected", () => {
    render(<SettingsPage />);

    expect(
      screen.queryByRole("textbox", { name: "Invoice Prefix" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.getByRole("textbox", { name: "Invoice Prefix" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Company Profile" }));

    expect(
      screen.queryByRole("textbox", { name: "Invoice Prefix" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("textbox", { name: "Legal Name" }),
    ).toBeInTheDocument();
  });

  it("renders all approved Bank Details fields", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.getByRole("heading", { name: "Bank Details", level: 2 }),
    ).toBeInTheDocument();

    const fieldLabels = [
      "Bank Name",
      "Account Holder",
      "Account Number",
      "IFSC",
      "SWIFT",
      "Branch",
      "UPI ID",
    ];

    for (const label of fieldLabels) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }
  });

  it("keeps Bank Details empty and read-only", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    const fieldLabels = [
      "Bank Name",
      "Account Holder",
      "Account Number",
      "IFSC",
      "SWIFT",
      "Branch",
      "UPI ID",
    ];

    for (const label of fieldLabels) {
      const field = screen.getByRole("textbox", { name: label });

      expect(field).toHaveValue("");
      expect(field).toHaveAttribute("readonly");
    }

    expect(
      screen.queryByRole("button", { name: /save|update/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Bank Details only when its section is selected", () => {
    render(<SettingsPage />);

    expect(
      screen.queryByRole("textbox", { name: "Bank Name" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.getByRole("textbox", { name: "Bank Name" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.queryByRole("textbox", { name: "Bank Name" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("textbox", { name: "Invoice Prefix" }),
    ).toBeInTheDocument();
  });

  it("renders all approved GST / Export fields", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      screen.getByRole("heading", { name: "GST / Export", level: 2 }),
    ).toBeInTheDocument();

    const fieldLabels = [
      "IRN Applicability",
      "LUT Reference",
      "LUT Validity",
      "Export Tax Treatment",
    ];

    for (const label of fieldLabels) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }
  });

  it("keeps GST / Export fields empty and read-only", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    const fieldLabels = [
      "IRN Applicability",
      "LUT Reference",
      "LUT Validity",
      "Export Tax Treatment",
    ];

    for (const label of fieldLabels) {
      const field = screen.getByRole("textbox", { name: label });

      expect(field).toHaveValue("");
      expect(field).toHaveAttribute("readonly");
    }

    expect(
      screen.queryByRole("button", { name: /save|update/i }),
    ).not.toBeInTheDocument();
  });

  it("shows GST / Export only when its section is selected", () => {
    render(<SettingsPage />);

    expect(
      screen.queryByRole("textbox", { name: "IRN Applicability" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      screen.getByRole("textbox", { name: "IRN Applicability" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.queryByRole("textbox", { name: "IRN Applicability" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("textbox", { name: "Bank Name" }),
    ).toBeInTheDocument();
  });

  it("renders all approved Email Settings fields", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    expect(
      screen.getByRole("heading", { name: "Email Settings", level: 2 }),
    ).toBeInTheDocument();

    const fieldLabels = [
      "Host",
      "Port",
      "Encryption",
      "Username",
      "From Name",
      "From Email",
      "Test Recipient",
    ];

    for (const label of fieldLabels) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
  });

  it("keeps Email Settings empty and read-only without actions", () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    const fieldLabels = [
      "Host",
      "Port",
      "Encryption",
      "Username",
      "Password",
      "From Name",
      "From Email",
      "Test Recipient",
    ];

    for (const label of fieldLabels) {
      const field = screen.getByLabelText(label);

      expect(field).toHaveValue("");
      expect(field).toHaveAttribute("readonly");
    }

    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );

    expect(
      screen.queryByRole("button", { name: /save|update|send|test email/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Email Settings only when selected", () => {
    render(<SettingsPage />);

    expect(
      screen.queryByRole("textbox", { name: "Host" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    expect(
      screen.getByRole("button", { name: "Email Settings" }),
    ).toHaveAttribute("aria-current", "page");

    expect(screen.getByRole("textbox", { name: "Host" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      screen.queryByRole("textbox", { name: "Host" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("textbox", { name: "IRN Applicability" }),
    ).toBeInTheDocument();
  });
});
