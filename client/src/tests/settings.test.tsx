import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SettingsPage from "../pages/settings/SettingsPage";

const requestId = "00000000-0000-4000-8000-000000000200";

function stubEmptySettingsFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();

    let data: unknown = {};
    if (url.endsWith("/settings/company")) {
      data = { company: null };
    } else if (url.endsWith("/settings/billing")) {
      data = { billing: null };
    } else if (url.endsWith("/settings/banks")) {
      data = { banks: [] };
    } else if (url.endsWith("/settings/tax")) {
      data = { tax: null };
    } else if (url.endsWith("/settings/email")) {
      data = { email: null };
    }

    return Promise.resolve(
      new Response(
        JSON.stringify({
          success: true,
          message: "Success",
          data,
          requestId,
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": requestId,
          },
        },
      ),
    );
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderSettingsPage() {
  stubEmptySettingsFetch();

  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <SettingsPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings page", () => {
  it("renders the approved P03 settings sections", async () => {
    renderSettingsPage();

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

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();
  });

  it("opens Company Profile by default", async () => {
    renderSettingsPage();

    expect(
      screen.getByRole("button", { name: "Company Profile" }),
    ).toHaveAttribute("aria-current", "page");

    expect(
      screen.getByRole("heading", { name: "Company Profile", level: 2 }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();
  });

  it("switches between settings sections", async () => {
    renderSettingsPage();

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

    expect(
      await screen.findByText("No bank accounts configured"),
    ).toBeInTheDocument();
  });

  it("renders all approved Company Profile fields", async () => {
    renderSettingsPage();

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();

    for (const label of [
      /Legal Name/i,
      /GSTIN/i,
      /PAN/i,
      /CIN/i,
      /Billing Address/i,
      /State/i,
      /PIN Code/i,
      /Country/i,
      /Email/i,
      /Phone/i,
    ]) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    expect(
      screen.getByRole("combobox", { name: /GST Registration Status/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Company Logo")).toBeInTheDocument();
    expect(screen.getByText("Authorized Signature")).toBeInTheDocument();
  });

  it("enables Company Profile editing and saving when unconfigured", async () => {
    renderSettingsPage();

    const legalName = await screen.findByRole("textbox", {
      name: /Legal Name/i,
    });
    const billingAddress = screen.getByRole("textbox", {
      name: /Billing Address/i,
    });

    expect(legalName).toHaveValue("");
    expect(legalName).not.toHaveAttribute("readonly");
    expect(billingAddress).toHaveValue("");
    expect(billingAddress).not.toHaveAttribute("readonly");

    expect(
      screen.getByRole("button", { name: "Save Company Profile" }),
    ).toBeInTheDocument();
  });

  it("shows Company Profile only when its section is selected", async () => {
    renderSettingsPage();

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.queryByRole("textbox", { name: /Legal Name/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Company Profile" }));

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();
  });

  it("renders all approved Invoice Settings fields", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.getByRole("heading", { name: "Invoice Settings", level: 2 }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("textbox", { name: /Financial Year/i }),
    ).toBeInTheDocument();

    for (const label of [
      /Financial Year/i,
      /Invoice Prefix/i,
      /Credit Note Prefix/i,
      /Debit Note Prefix/i,
      /Currency/i,
      /Terms/i,
      /Notes/i,
      /Invoice Footer/i,
    ]) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    for (const label of [/Starting Number/i, /Padding/i, /Due Days/i]) {
      expect(
        screen.getByRole("spinbutton", { name: label }),
      ).toBeInTheDocument();
    }
  });

  it("enables Invoice Settings editing and saving", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    const financialYear = await screen.findByRole("textbox", {
      name: /Financial Year/i,
    });

    expect(financialYear).toHaveValue("");
    expect(financialYear).not.toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", { name: "Save Invoice Settings" }),
    ).toBeInTheDocument();
  });

  it("shows Invoice Settings only when its section is selected", async () => {
    renderSettingsPage();

    expect(
      screen.queryByRole("textbox", { name: /Invoice Prefix/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      await screen.findByRole("textbox", { name: /Invoice Prefix/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Company Profile" }));

    expect(
      screen.queryByRole("textbox", { name: /Invoice Prefix/i }),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toBeInTheDocument();
  });

  it("renders all approved Bank Details fields when adding an account", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.getByRole("heading", { name: "Bank Details", level: 2 }),
    ).toBeInTheDocument();

    const addButtons = await screen.findAllByRole("button", {
      name: "Add Bank Account",
    });
    fireEvent.click(addButtons[0]);

    for (const label of [
      /Bank Name/i,
      /Account Holder/i,
      /Account Number/i,
      /IFSC/i,
      /SWIFT/i,
      /Branch/i,
      /UPI ID/i,
    ]) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    expect(
      screen.getByRole("checkbox", { name: /Set as default bank account/i }),
    ).toBeInTheDocument();
  });

  it("shows empty Bank Details state and opens editable creation form", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      await screen.findByText("No bank accounts configured"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Add Bank Account" })[0],
    );

    const bankName = screen.getByRole("textbox", { name: /Bank Name/i });
    expect(bankName).toHaveValue("");
    expect(bankName).not.toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", { name: "Save Bank Account" }),
    ).toBeInTheDocument();
  });

  it("shows Bank Details only when its section is selected", async () => {
    renderSettingsPage();

    expect(
      screen.queryByRole("heading", { name: "Bank Details", level: 2 }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      await screen.findByText("No bank accounts configured"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invoice Settings" }));

    expect(
      screen.queryByText("No bank accounts configured"),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("textbox", { name: /Invoice Prefix/i }),
    ).toBeInTheDocument();
  });

  it("renders all approved GST / Export fields", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      screen.getByRole("heading", { name: "GST / Export", level: 2 }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("combobox", { name: /IRN Applicability/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: /Export Tax Treatment/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /LUT Reference/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/LUT Valid From/i)).toHaveAttribute(
      "type",
      "date",
    );
    expect(screen.getByLabelText(/LUT Valid To/i)).toHaveAttribute(
      "type",
      "date",
    );
  });

  it("enables GST / Export editing and saving with default pending states", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    const irnSelect = await screen.findByRole("combobox", {
      name: /IRN Applicability/i,
    });
    const exportSelect = screen.getByRole("combobox", {
      name: /Export Tax Treatment/i,
    });

    expect(irnSelect).toHaveValue("PENDING_CONFIRMATION");
    expect(exportSelect).toHaveValue("PENDING_CONFIRMATION");
    expect(
      screen.getByRole("button", { name: "Save GST / Export Settings" }),
    ).toBeInTheDocument();
  });

  it("shows GST / Export only when its section is selected", async () => {
    renderSettingsPage();

    expect(
      screen.queryByRole("combobox", { name: /IRN Applicability/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      await screen.findByRole("combobox", { name: /IRN Applicability/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bank Details" }));

    expect(
      screen.queryByRole("combobox", { name: /IRN Applicability/i }),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByText("No bank accounts configured"),
    ).toBeInTheDocument();
  });

  it("renders all approved Email Settings fields", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    expect(
      screen.getByRole("heading", { name: "Email Settings", level: 2 }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("textbox", { name: /Host/i }),
    ).toBeInTheDocument();

    for (const label of [
      /Host/i,
      /Username/i,
      /From Name/i,
      /From Email/i,
      /Test Recipient/i,
    ]) {
      expect(screen.getByRole("textbox", { name: label })).toBeInTheDocument();
    }

    expect(
      screen.getByRole("spinbutton", { name: /Port/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: /Encryption/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toHaveAttribute(
      "type",
      "password",
    );
  });

  it("enables Email Settings editing, write-only password, and test email action", async () => {
    renderSettingsPage();

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    const host = await screen.findByRole("textbox", { name: /Host/i });
    const password = screen.getByLabelText(/^Password/i);

    expect(host).toHaveValue("");
    expect(host).not.toHaveAttribute("readonly");
    expect(password).toHaveValue("");
    expect(password).not.toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", { name: "Save Email Settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Send Test Email" }),
    ).toBeInTheDocument();
  });

  it("shows Email Settings only when selected", async () => {
    renderSettingsPage();

    expect(
      screen.queryByRole("textbox", { name: /Host/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Email Settings" }));

    expect(
      screen.getByRole("button", { name: "Email Settings" }),
    ).toHaveAttribute("aria-current", "page");

    expect(
      await screen.findByRole("textbox", { name: /Host/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "GST / Export" }));

    expect(
      screen.queryByRole("textbox", { name: /Host/i }),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("combobox", { name: /IRN Applicability/i }),
    ).toBeInTheDocument();
  });
});
