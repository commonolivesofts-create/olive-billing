import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";
import { advanceSessionGeneration } from "../api/sessionEvents";
import type {
  BankAccount,
  BillingSettings,
  CompanySettings,
  EmailSettings,
  TaxSettings,
} from "../api/settings.schemas";
import { AuthContext } from "../auth/AuthContext";
import type { AuthContextValue } from "../auth/auth.types";
import BankDetailsSection from "../pages/settings/BankDetailsSection";
import CompanyProfileSection from "../pages/settings/CompanyProfileSection";
import EmailSettingsSection from "../pages/settings/EmailSettingsSection";
import GSTExportSection from "../pages/settings/GSTExportSection";
import InvoiceSettingsSection from "../pages/settings/InvoiceSettingsSection";

const requestId = "00000000-0000-4000-8000-000000000301";

const sampleCompany: CompanySettings = {
  legalName: "Olive Software Private Limited",
  billingAddress: "123 Business Park, Baner",
  state: "Maharashtra",
  pin: "411045",
  country: "IN",
  gstRegistrationStatus: "REGISTERED",
  gstin: "27ABCDE1234F1Z5",
  pan: "ABCDE1234F",
  cin: "U72900PN2026PTC000001",
  email: "billing@example.com",
  phone: "+91 2000000000",
  logoAssetId: "10",
  signatureAssetId: null,
};

const sampleBilling: BillingSettings = {
  financialYear: "2026-27",
  invoicePrefix: "INV",
  startingNumber: 1,
  padding: 4,
  creditNotePrefix: "CN",
  debitNotePrefix: "DN",
  dueDays: 30,
  currency: "INR",
  terms: "Payment due within 30 days",
  notes: "Thank you for your business",
  invoiceFooter: "Registered office Pune",
};

const sampleBank1: BankAccount = {
  id: "1",
  bankName: "Primary Bank",
  accountHolder: "Olive Software Private Limited",
  accountNumber: "001234567890",
  ifsc: "ABCD0123456",
  swift: null,
  branch: "Pune",
  upiId: null,
  isDefault: true,
};

const sampleBank2: BankAccount = {
  id: "2",
  bankName: "Secondary Bank",
  accountHolder: "Olive Software Private Limited",
  accountNumber: "998877665544",
  ifsc: "WXYZ0654321",
  swift: "WXYZINBB",
  branch: "Mumbai",
  upiId: "olive@upi",
  isDefault: false,
};

const sampleTax: TaxSettings = {
  irnApplicability: "APPLICABLE",
  lutReference: "AD270326000001A",
  lutValidFrom: "2026-04-01",
  lutValidTo: "2027-03-31",
  exportTaxTreatment: "LUT_WITHOUT_IGST",
};

const sampleEmail: EmailSettings = {
  host: "smtp.example.com",
  port: 587,
  encryption: "STARTTLS",
  username: "mailer@example.com",
  fromName: "Olive Billing",
  fromEmail: "billing@example.com",
  hasPassword: true,
};

function createJsonResponse(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: true,
      message: "Success",
      data,
      requestId,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
      },
    },
  );
}

function createErrorResponse(
  status: number,
  code: string,
  details: Array<{ field: string; message: string }> = [],
) {
  return new Response(
    JSON.stringify({
      success: false,
      message: "Backend error detail",
      data: null,
      error: {
        code,
        details,
      },
      requestId,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
      },
    },
  );
}

function createPngFile(name = "logo.png") {
  const bytes = new Uint8Array(new ArrayBuffer(32));
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  return new File([bytes], name, { type: "image/png" });
}

function createJpegFile(name = "sig.jpg") {
  const bytes = new Uint8Array(new ArrayBuffer(16));
  bytes[0] = 255;
  bytes[1] = 216;
  bytes[14] = 255;
  bytes[15] = 217;
  return new File([bytes], name, { type: "image/jpeg" });
}

function renderWithQueryClient(
  ui: React.ReactElement,
  authValue?: AuthContextValue,
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const wrapped = authValue ? (
    <AuthContext.Provider value={authValue}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </AuthContext.Provider>
  ) : (
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );

  return {
    client,
    ...render(wrapped),
  };
}

afterEach(() => {
  cleanup();
  clearCsrfToken();
  vi.unstubAllGlobals();
});

describe("CompanyProfileSection integration", () => {
  it("shows loading and error recovery states", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createErrorResponse(503, "SERVICE_UNAVAILABLE"))
      .mockResolvedValueOnce(createJsonResponse({ company: sampleCompany }));

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<CompanyProfileSection />);

    expect(screen.getByText("Loading company profile...")).toBeInTheDocument();

    expect(
      await screen.findByText("Unable to load company profile"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toHaveValue(sampleCompany.legalName);
  });

  it("handles unconfigured company data, uploads logo & signature with preview, and saves", async () => {
    setCsrfToken("csrf-company-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/company") && method === "GET") {
        return Promise.resolve(createJsonResponse({ company: null }));
      }
      if (url.endsWith("/settings/company/logo") && method === "POST") {
        return Promise.resolve(
          createJsonResponse({
            asset: { id: "21", url: "/api/v1/settings/assets/21" },
          }),
        );
      }
      if (url.endsWith("/settings/company/signature") && method === "POST") {
        return Promise.resolve(
          createJsonResponse({
            asset: { id: "22", url: "/api/v1/settings/assets/22" },
          }),
        );
      }
      if (url.endsWith("/settings/company") && method === "PUT") {
        const body = JSON.parse(init?.body as string) as CompanySettings;
        return Promise.resolve(createJsonResponse({ company: body }));
      }

      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<CompanyProfileSection />);

    expect(
      await screen.findByText(
        "Company profile has not been configured yet. Complete the required fields and save.",
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: /Legal Name/i }), {
      target: { value: sampleCompany.legalName },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /GSTIN/i }), {
      target: { value: sampleCompany.gstin },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /PAN/i }), {
      target: { value: sampleCompany.pan },
    });
    fireEvent.change(
      screen.getByRole("textbox", { name: /Billing Address/i }),
      {
        target: { value: sampleCompany.billingAddress },
      },
    );
    fireEvent.change(screen.getByRole("textbox", { name: /State/i }), {
      target: { value: sampleCompany.state },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /PIN Code/i }), {
      target: { value: sampleCompany.pin },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Email/i }), {
      target: { value: sampleCompany.email },
    });

    const logoInput = screen.getByLabelText("Upload Company Logo");
    fireEvent.change(logoInput, { target: { files: [createPngFile()] } });

    const logoPreview = await screen.findByAltText("Company Logo preview");
    expect(logoPreview).toHaveAttribute("src", "/api/v1/settings/assets/21");

    const sigInput = screen.getByLabelText("Upload Authorized Signature");
    fireEvent.change(sigInput, { target: { files: [createJpegFile()] } });

    const sigPreview = await screen.findByAltText(
      "Authorized Signature preview",
    );
    expect(sigPreview).toHaveAttribute("src", "/api/v1/settings/assets/22");

    fireEvent.click(
      screen.getByRole("button", { name: "Save Company Profile" }),
    );

    expect(
      await screen.findByText("Company profile saved."),
    ).toBeInTheDocument();

    const putCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/settings/company") && init?.method === "PUT",
    );
    expect(putCall).toBeDefined();
    expect(
      JSON.parse((putCall?.[1] as RequestInit).body as string),
    ).toMatchObject({
      legalName: sampleCompany.legalName,
      logoAssetId: "21",
      signatureAssetId: "22",
    });
  });

  it("shows a preview for a saved company asset after reload", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(createJsonResponse({ company: sampleCompany }));

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<CompanyProfileSection />);

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toHaveValue(sampleCompany.legalName);

    const logoPreview = await screen.findByAltText("Company Logo preview");
    expect(logoPreview).toHaveAttribute(
      "src",
      `/api/v1/settings/assets/${sampleCompany.logoAssetId}`,
    );
    expect(
      screen.getByRole("button", { name: "Remove Company Logo" }),
    ).toBeInTheDocument();
  });

  it("shows upload errors for invalid images and maps 422 validation errors", async () => {
    setCsrfToken("csrf-company-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/company") && method === "GET") {
        return Promise.resolve(createJsonResponse({ company: sampleCompany }));
      }
      if (url.endsWith("/settings/company") && method === "PUT") {
        return Promise.resolve(
          createErrorResponse(422, "VALIDATION_ERROR", [
            { field: "gstin", message: "Raw backend GSTIN detail" },
          ]),
        );
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<CompanyProfileSection />);

    expect(
      await screen.findByRole("textbox", { name: /Legal Name/i }),
    ).toHaveValue(sampleCompany.legalName);

    const invalidFile = new File(["<svg/>"], "bad.svg", {
      type: "image/svg+xml",
    });
    fireEvent.change(screen.getByLabelText("Upload Company Logo"), {
      target: { files: [invalidFile] },
    });

    expect(
      await screen.findByText("Only PNG or JPEG images are allowed."),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Save Company Profile" }),
    );

    expect(
      await screen.findByText("Enter a valid 15-character GSTIN."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Please review the submitted information."),
    ).toBeInTheDocument();
  });
});

describe("InvoiceSettingsSection integration", () => {
  it("loads all fields including invoiceFooter, validates series length, and displays 409 conflicts", async () => {
    setCsrfToken("csrf-billing-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/billing") && method === "GET") {
        return Promise.resolve(createJsonResponse({ billing: sampleBilling }));
      }
      if (url.endsWith("/settings/billing") && method === "PUT") {
        return Promise.resolve(createErrorResponse(409, "DUPLICATE_RECORD"));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<InvoiceSettingsSection />);

    const footer = await screen.findByRole("textbox", {
      name: /Invoice Footer/i,
    });
    expect(footer).toHaveValue(sampleBilling.invoiceFooter);

    fireEvent.change(screen.getByRole("textbox", { name: /Invoice Prefix/i }), {
      target: { value: "LONGPRE" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save Invoice Settings" }),
    );

    expect(
      await screen.findByText(
        "Generated document number exceeds 16 characters.",
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: /Invoice Prefix/i }), {
      target: { value: "INV" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save Invoice Settings" }),
    );

    expect(
      await screen.findByText(
        "The billing configuration conflicts with an already-issued document series.",
      ),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith("/settings/billing") && init?.method === "PUT",
      ),
    ).toHaveLength(1);
  });
});

describe("BankDetailsSection integration", () => {
  it("lists multiple banks, distinguishes default, creates, edits, sets default, and deletes", async () => {
    setCsrfToken("csrf-banks-test");

    let banks: BankAccount[] = [sampleBank1, sampleBank2];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/banks") && method === "GET") {
        return Promise.resolve(createJsonResponse({ banks }));
      }

      if (url.endsWith("/settings/banks") && method === "POST") {
        const payload = JSON.parse(init?.body as string) as Omit<
          BankAccount,
          "id"
        >;
        const created: BankAccount = { id: "3", ...payload };
        banks = [...banks, created];
        return Promise.resolve(createJsonResponse({ bank: created }, 201));
      }

      if (url.endsWith("/settings/banks/2/default") && method === "PUT") {
        banks = banks.map((b) => ({ ...b, isDefault: b.id === "2" }));
        return Promise.resolve(
          createJsonResponse({
            bank: banks.find((b) => b.id === "2"),
          }),
        );
      }

      if (url.endsWith("/settings/banks/2") && method === "PUT") {
        const payload = JSON.parse(init?.body as string) as Omit<
          BankAccount,
          "id"
        >;
        banks = banks.map((b) => (b.id === "2" ? { id: "2", ...payload } : b));
        return Promise.resolve(
          createJsonResponse({
            bank: banks.find((b) => b.id === "2"),
          }),
        );
      }

      if (url.endsWith("/settings/banks/3") && method === "DELETE") {
        banks = banks.filter((b) => b.id !== "3");
        return Promise.resolve(createJsonResponse({}));
      }

      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<BankDetailsSection />);

    const bank1Card = await screen.findByRole("article", {
      name: "Primary Bank account",
    });
    const bank2Card = screen.getByRole("article", {
      name: "Secondary Bank account",
    });

    expect(within(bank1Card).getByText("Default")).toBeInTheDocument();
    expect(
      within(bank1Card).queryByRole("button", { name: "Set as Default" }),
    ).not.toBeInTheDocument();
    expect(within(bank1Card).getByText("001234567890")).toBeInTheDocument();

    expect(within(bank2Card).queryByText("Default")).not.toBeInTheDocument();
    expect(
      within(bank2Card).getByRole("button", { name: "Set as Default" }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(bank2Card).getByRole("button", { name: "Set as Default" }),
    );

    expect(
      await screen.findByText(
        "Secondary Bank is now the default bank account.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      const updatedBank2Card = screen.getByRole("article", {
        name: "Secondary Bank account",
      });
      expect(within(updatedBank2Card).getByText("Default")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add Bank Account" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Bank Name/i }), {
      target: { value: "Third Bank" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Account Holder/i }), {
      target: { value: "Olive Software Private Limited" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Account Number/i }), {
      target: { value: "0001122334455" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /IFSC/i }), {
      target: { value: "HDFC0001234" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Branch/i }), {
      target: { value: "Bengaluru" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Bank Account" }));

    expect(await screen.findByText("Bank account added.")).toBeInTheDocument();
    const bank3Card = await screen.findByRole("article", {
      name: "Third Bank account",
    });
    expect(within(bank3Card).getByText("0001122334455")).toBeInTheDocument();

    fireEvent.click(within(bank3Card).getByRole("button", { name: "Delete" }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: "Delete bank account",
    });
    fireEvent.click(
      within(confirmDialog).getByRole("button", {
        name: "Delete Bank Account",
      }),
    );

    expect(
      await screen.findByText("Bank account deleted."),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole("article", { name: "Third Bank account" }),
      ).not.toBeInTheDocument();
    });
  });

  it("prevents duplicate bank submissions while a mutation is in flight", async () => {
    setCsrfToken("csrf-banks-test");

    let resolvePost!: (response: Response) => void;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/banks") && method === "GET") {
        return Promise.resolve(createJsonResponse({ banks: [] }));
      }
      if (url.endsWith("/settings/banks") && method === "POST") {
        return new Promise<Response>((resolve) => {
          resolvePost = resolve;
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<BankDetailsSection />);

    const addButtons = await screen.findAllByRole("button", {
      name: "Add Bank Account",
    });
    fireEvent.click(addButtons[0]);

    fireEvent.change(screen.getByRole("textbox", { name: /Bank Name/i }), {
      target: { value: "Single Submit Bank" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Account Holder/i }), {
      target: { value: "Olive Software Private Limited" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Account Number/i }), {
      target: { value: "1234567890" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /IFSC/i }), {
      target: { value: "ABCD0123456" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Branch/i }), {
      target: { value: "Pune" },
    });

    const saveButton = screen.getByRole("button", {
      name: "Save Bank Account",
    });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) =>
            String(url).endsWith("/settings/banks") && init?.method === "POST",
        ),
      ).toHaveLength(1);
    });

    resolvePost(createJsonResponse({ bank: sampleBank1 }, 201));

    expect(await screen.findByText("Bank account added.")).toBeInTheDocument();
  });

  it("shows a readable message when deleting the default or referenced bank is rejected with 409", async () => {
    setCsrfToken("csrf-banks-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/banks") && method === "GET") {
        return Promise.resolve(createJsonResponse({ banks: [sampleBank1] }));
      }
      if (url.endsWith("/settings/banks/1") && method === "DELETE") {
        return Promise.resolve(createErrorResponse(409, "INVALID_STATUS"));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<BankDetailsSection />);

    const bankCard = await screen.findByRole("article", {
      name: "Primary Bank account",
    });

    fireEvent.click(within(bankCard).getByRole("button", { name: "Delete" }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: "Delete bank account",
    });
    fireEvent.click(
      within(confirmDialog).getByRole("button", {
        name: "Delete Bank Account",
      }),
    );

    expect(
      await screen.findByText(
        "This bank account cannot be deleted. It may be the default bank account or referenced by issued documents. Make another bank the default, then try again.",
      ),
    ).toBeInTheDocument();
  });
});

describe("GSTExportSection integration", () => {
  it("loads separate LUT date fields, enforces conditional LUT validation, and saves", async () => {
    setCsrfToken("csrf-tax-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/tax") && method === "GET") {
        return Promise.resolve(createJsonResponse({ tax: null }));
      }
      if (url.endsWith("/settings/tax") && method === "PUT") {
        const body = JSON.parse(init?.body as string) as TaxSettings;
        return Promise.resolve(createJsonResponse({ tax: body }));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<GSTExportSection />);

    const exportSelect = await screen.findByRole("combobox", {
      name: /Export Tax Treatment/i,
    });
    fireEvent.change(exportSelect, { target: { value: "LUT_WITHOUT_IGST" } });

    fireEvent.click(
      screen.getByRole("button", { name: "Save GST / Export Settings" }),
    );

    expect(
      await screen.findByText("LUT reference and validity dates are required."),
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByRole("combobox", { name: /IRN Applicability/i }),
      { target: { value: sampleTax.irnApplicability } },
    );
    fireEvent.change(screen.getByRole("textbox", { name: /LUT Reference/i }), {
      target: { value: sampleTax.lutReference },
    });
    fireEvent.change(screen.getByLabelText(/LUT Valid From/i), {
      target: { value: sampleTax.lutValidFrom },
    });
    fireEvent.change(screen.getByLabelText(/LUT Valid To/i), {
      target: { value: sampleTax.lutValidTo },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save GST / Export Settings" }),
    );

    expect(
      await screen.findByText("GST / Export settings saved."),
    ).toBeInTheDocument();
  });
});

describe("EmailSettingsSection integration", () => {
  it("keeps password write-only, offers backend-supported encryption, omits blank password on save, and sends test email", async () => {
    setCsrfToken("csrf-email-test");

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/email") && method === "GET") {
        return Promise.resolve(createJsonResponse({ email: sampleEmail }));
      }
      if (url.endsWith("/settings/email") && method === "PUT") {
        const body = JSON.parse(init?.body as string) as Record<
          string,
          unknown
        >;
        return Promise.resolve(
          createJsonResponse({
            email: {
              host: body.host,
              port: body.port,
              encryption: body.encryption,
              username: body.username,
              fromName: body.fromName,
              fromEmail: body.fromEmail,
              hasPassword: true,
            },
          }),
        );
      }
      if (url.endsWith("/settings/email/test") && method === "POST") {
        return Promise.resolve(createJsonResponse({ sent: true }));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(<EmailSettingsSection />);

    expect(await screen.findByRole("textbox", { name: /Host/i })).toHaveValue(
      sampleEmail.host,
    );
    expect(screen.getByLabelText(/^Password/i)).toHaveValue("");
    expect(
      screen.getByText(
        "A password is saved on the server. Leave blank to keep the existing password.",
      ),
    ).toBeInTheDocument();

    const encryptionSelect = screen.getByRole("combobox", {
      name: /Encryption/i,
    });
    expect(
      within(encryptionSelect).queryByRole("option", { name: /None/i }),
    ).not.toBeInTheDocument();
    expect(
      within(encryptionSelect).getByRole("option", { name: "STARTTLS" }),
    ).toHaveValue("STARTTLS");
    expect(
      within(encryptionSelect).getByRole("option", { name: "TLS" }),
    ).toHaveValue("TLS");

    fireEvent.click(
      screen.getByRole("button", { name: "Save Email Settings" }),
    );

    expect(
      await screen.findByText("Email settings saved."),
    ).toBeInTheDocument();

    const putCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/settings/email") && init?.method === "PUT",
    );
    const sentPayload = JSON.parse(
      (putCall?.[1] as RequestInit).body as string,
    ) as Record<string, unknown>;
    expect("password" in sentPayload).toBe(false);

    fireEvent.change(screen.getByRole("textbox", { name: /Test Recipient/i }), {
      target: { value: "verify@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Test Email" }));

    expect(
      await screen.findByText("Test email was accepted by the SMTP server."),
    ).toBeInTheDocument();
  });

  it("ignores stale mutation results after session generation advances on logout", async () => {
    setCsrfToken("csrf-email-test");

    let resolvePut!: (response: Response) => void;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/settings/tax") && method === "GET") {
        return Promise.resolve(createJsonResponse({ tax: sampleTax }));
      }
      if (url.endsWith("/settings/tax") && method === "PUT") {
        return new Promise<Response>((resolve) => {
          resolvePut = resolve;
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const authValue: AuthContextValue = {
      state: {
        status: "authenticated",
        user: { id: "1", name: "Admin", email: "admin@example.com" },
      },
      operation: null,
      restoreSession: vi.fn(async () => undefined),
      login: vi.fn(async () => undefined),
      logout: vi.fn(async () => undefined),
      changePassword: vi.fn(async () => undefined),
      refreshCsrfToken: vi.fn(async () => undefined),
      invalidateSession: vi.fn(async () => undefined),
    };

    renderWithQueryClient(<GSTExportSection />, authValue);

    expect(
      await screen.findByRole("textbox", { name: /LUT Reference/i }),
    ).toHaveValue(sampleTax.lutReference);

    fireEvent.click(
      screen.getByRole("button", { name: "Save GST / Export Settings" }),
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith("/settings/tax") && init?.method === "PUT",
        ),
      ).toBe(true);
    });

    advanceSessionGeneration();
    resolvePut(createJsonResponse({ tax: sampleTax }));

    await waitFor(() => {
      expect(
        screen.queryByText("GST / Export settings saved."),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
