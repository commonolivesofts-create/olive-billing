import { afterEach, describe, expect, it, vi } from "vitest";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";
import { getSafeValidationFieldErrors } from "../api/errors";
import {
  advanceSessionGeneration,
  getSessionGeneration,
  subscribeToSessionFailures,
} from "../api/sessionEvents";
import {
  createBankAccount,
  deleteBankAccount,
  getBankAccounts,
  getBillingSettings,
  getCompanySettings,
  getEmailSettings,
  getTaxSettings,
  sendTestEmail,
  setDefaultBankAccount,
  updateBankAccount,
  updateBillingSettings,
  updateCompanySettings,
  updateEmailSettings,
  updateTaxSettings,
  uploadCompanyLogo,
  uploadCompanySignature,
} from "../api/settings";
import {
  bankAccountInputSchema,
  bankAccountSchema,
  bankListDataSchema,
  billingSettingsSchema,
  companyAssetDataSchema,
  companySettingsSchema,
  emailDataSchema,
  emailSettingsInputSchema,
  emailSettingsSchema,
  MAX_COMPANY_ASSET_BYTES,
  SMTP_ENCRYPTION_VALUES,
  taxSettingsSchema,
  testEmailDataSchema,
  type BankAccount,
  type BankAccountInput,
  type BillingSettings,
  type CompanySettings,
  type EmailSettings,
  type EmailSettingsInput,
  type TaxSettings,
} from "../api/settings.schemas";

const requestId = "00000000-0000-4000-8000-000000000101";

const validCompany: CompanySettings = {
  legalName: "Olive Software Private Limited",
  billingAddress: "123 Business Park, Baner Road",
  state: "Maharashtra",
  pin: "411045",
  country: "IN",
  gstRegistrationStatus: "REGISTERED",
  gstin: "27ABCDE1234F1Z5",
  pan: "ABCDE1234F",
  cin: null,
  email: "billing@example.com",
  phone: "+91 0000000000",
  logoAssetId: null,
  signatureAssetId: null,
};

const validBilling: BillingSettings = {
  financialYear: "2026-27",
  invoicePrefix: "INV",
  startingNumber: 1,
  padding: 4,
  creditNotePrefix: "CN",
  debitNotePrefix: "DN",
  dueDays: 30,
  currency: "INR",
  terms: "Payment due within 30 days",
  notes: "",
  invoiceFooter: "",
};

const validBankInput: BankAccountInput = {
  bankName: "Example Bank",
  accountHolder: "Olive Software Private Limited",
  accountNumber: "001234567890",
  ifsc: "ABCD0123456",
  swift: null,
  branch: "Pune",
  upiId: null,
  isDefault: true,
};

const validBank: BankAccount = {
  id: "1",
  ...validBankInput,
};

const validTax: TaxSettings = {
  irnApplicability: "PENDING_CONFIRMATION",
  lutReference: null,
  lutValidFrom: null,
  lutValidTo: null,
  exportTaxTreatment: "PENDING_CONFIRMATION",
};

const validEmailInput: EmailSettingsInput = {
  host: "smtp.example.com",
  port: 587,
  encryption: "STARTTLS",
  username: "mailer@example.com",
  password: "  smtp-secret-value  ",
  fromName: "Olive Billing",
  fromEmail: "billing@example.com",
};

const validEmailResponse: EmailSettings = {
  host: "smtp.example.com",
  port: 587,
  encryption: "STARTTLS",
  username: "mailer@example.com",
  fromName: "Olive Billing",
  fromEmail: "billing@example.com",
  hasPassword: true,
};

function createPngBytes(size = 32): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(size));
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  return bytes;
}

function createJpegBytes(size = 16): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(size));
  bytes[0] = 255;
  bytes[1] = 216;
  bytes[size - 2] = 255;
  bytes[size - 1] = 217;
  return bytes;
}

function mockSuccess(data: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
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
          "Cache-Control": "no-store",
        },
      },
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

function mockFailure(
  status: number,
  code: string,
  details: Array<{ field: string; message: string }> = [],
  headers: Record<string, string> = {},
) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: false,
        message: "Backend diagnostic message",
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
          ...headers,
        },
      },
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  clearCsrfToken();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Settings contract schemas", () => {
  it("validates registered and unregistered company settings", () => {
    expect(companySettingsSchema.parse(validCompany)).toEqual(validCompany);

    const unregistered: CompanySettings = {
      ...validCompany,
      gstRegistrationStatus: "UNREGISTERED",
      gstin: null,
      pan: null,
    };

    expect(companySettingsSchema.parse(unregistered)).toEqual(unregistered);
  });

  it("rejects invalid company GSTIN, PIN, PAN mismatch, and unknown fields", () => {
    expect(
      companySettingsSchema.safeParse({
        ...validCompany,
        gstin: null,
      }).success,
    ).toBe(false);

    expect(
      companySettingsSchema.safeParse({
        ...validCompany,
        pin: "4110",
      }).success,
    ).toBe(false);

    expect(
      companySettingsSchema.safeParse({
        ...validCompany,
        pan: "ZZZZZ9999Z",
      }).success,
    ).toBe(false);

    expect(
      companySettingsSchema.safeParse({
        ...validCompany,
        extraField: "unexpected",
      }).success,
    ).toBe(false);
  });

  it("accepts controlled same-origin asset URLs and rejects remote URLs", () => {
    expect(
      companyAssetDataSchema.parse({
        asset: { id: "1", url: "/api/v1/settings/assets/1" },
      }),
    ).toEqual({
      asset: { id: "1", url: "/api/v1/settings/assets/1" },
    });

    for (const url of [
      "https://evil.example.com/logo.png",
      "//evil.example.com/logo.png",
      "javascript:alert(1)",
      "/api/v1/settings/assets/../secret",
      "/other/assets/1",
    ]) {
      expect(
        companyAssetDataSchema.safeParse({
          asset: { id: "1", url },
        }).success,
      ).toBe(false);
    }
  });

  it("enforces billing financial year and GST 16-character series limits", () => {
    expect(billingSettingsSchema.parse(validBilling)).toEqual(validBilling);

    expect(
      billingSettingsSchema.safeParse({
        ...validBilling,
        financialYear: "2026-28",
      }).success,
    ).toBe(false);

    expect(
      billingSettingsSchema.safeParse({
        ...validBilling,
        invoicePrefix: "LONGERPREFIX",
        padding: 4,
      }).success,
    ).toBe(false);
  });

  it("preserves bank account numbers as strings and enforces single-default list", () => {
    expect(bankAccountInputSchema.parse(validBankInput)).toEqual(
      validBankInput,
    );

    expect(
      bankAccountInputSchema.safeParse({
        ...validBankInput,
        accountNumber: 123456789,
      }).success,
    ).toBe(false);

    expect(
      bankAccountInputSchema.safeParse({
        ...validBankInput,
        accountNumber: " 001234567890 ",
      }).success,
    ).toBe(false);

    expect(
      bankAccountSchema.safeParse({
        ...validBank,
        id: 1,
      }).success,
    ).toBe(false);

    expect(
      bankListDataSchema.parse({
        banks: [
          validBank,
          {
            ...validBank,
            id: "2",
            accountNumber: "9988776655",
            isDefault: false,
          },
        ],
      }).banks,
    ).toHaveLength(2);

    expect(
      bankListDataSchema.safeParse({
        banks: [validBank, { ...validBank, id: "2", isDefault: true }],
      }).success,
    ).toBe(false);
  });

  it("validates tax LUT requirements and date ordering", () => {
    expect(taxSettingsSchema.parse(validTax)).toEqual(validTax);

    const validLutTax: TaxSettings = {
      irnApplicability: "APPLICABLE",
      lutReference: "AD270326000001A",
      lutValidFrom: "2026-04-01",
      lutValidTo: "2027-03-31",
      exportTaxTreatment: "LUT_WITHOUT_IGST",
    };

    expect(taxSettingsSchema.parse(validLutTax)).toEqual(validLutTax);

    expect(
      taxSettingsSchema.safeParse({
        ...validLutTax,
        lutReference: null,
      }).success,
    ).toBe(false);

    expect(
      taxSettingsSchema.safeParse({
        ...validLutTax,
        lutValidTo: "2026-03-31",
      }).success,
    ).toBe(false);
  });

  it("supports backend-approved STARTTLS and TLS and rejects disclosed SMTP passwords", () => {
    for (const encryption of SMTP_ENCRYPTION_VALUES) {
      expect(
        emailSettingsInputSchema.parse({
          ...validEmailInput,
          encryption,
        }).encryption,
      ).toBe(encryption);

      expect(
        emailSettingsSchema.parse({
          ...validEmailResponse,
          encryption,
        }).encryption,
      ).toBe(encryption);
    }

    expect(
      emailSettingsInputSchema.safeParse({
        ...validEmailInput,
        encryption: "NONE",
      }).success,
    ).toBe(false);
    expect(
      emailSettingsSchema.safeParse({
        ...validEmailResponse,
        encryption: "NONE",
      }).success,
    ).toBe(false);

    expect(emailSettingsInputSchema.parse(validEmailInput).password).toBe(
      "  smtp-secret-value  ",
    );

    expect(
      emailDataSchema.safeParse({
        email: {
          ...validEmailResponse,
          password: "leaked-secret",
        },
      }).success,
    ).toBe(false);

    expect(testEmailDataSchema.safeParse({ sent: false }).success).toBe(false);
  });
});

describe("Settings API service", () => {
  it("retrieves and updates company settings with CSRF and same-origin cookies", async () => {
    const getMock = mockSuccess({ company: null });

    const emptyResult = await getCompanySettings();
    expect(emptyResult.data).toEqual({ company: null });
    expect(getMock).toHaveBeenCalledWith(
      "/api/v1/settings/company",
      expect.objectContaining({
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      }),
    );
    expect(
      new Headers((getMock.mock.calls[0][1] as RequestInit).headers).has(
        "X-CSRF-Token",
      ),
    ).toBe(false);

    setCsrfToken("csrf-settings-token");
    const putMock = mockSuccess({ company: validCompany });

    const updated = await updateCompanySettings(validCompany);
    expect(updated.data).toEqual({ company: validCompany });

    const [url, options] = putMock.mock.calls[0];
    const headers = new Headers((options as RequestInit).headers);

    expect(url).toBe("/api/v1/settings/company");
    expect((options as RequestInit).method).toBe("PUT");
    expect((options as RequestInit).credentials).toBe("same-origin");
    expect(headers.get("X-CSRF-Token")).toBe("csrf-settings-token");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse((options as RequestInit).body as string)).toEqual(
      validCompany,
    );
  });

  it("uploads PNG logo and JPEG signature via multipart field 'file' without setting Content-Type", async () => {
    setCsrfToken("csrf-upload-token");

    const logoAsset = { id: "10", url: "/api/v1/settings/assets/10" };
    const logoFetch = mockSuccess({ asset: logoAsset });
    const pngFile = new File(
      [createPngBytes(MAX_COMPANY_ASSET_BYTES)],
      "logo.png",
      {
        type: "image/png",
      },
    );

    const logoResult = await uploadCompanyLogo(pngFile);
    expect(logoResult.data).toEqual({ asset: logoAsset });

    const [logoUrl, logoInit] = logoFetch.mock.calls[0];
    const logoHeaders = new Headers((logoInit as RequestInit).headers);
    expect(logoUrl).toBe("/api/v1/settings/company/logo");
    expect((logoInit as RequestInit).method).toBe("POST");
    expect((logoInit as RequestInit).credentials).toBe("same-origin");
    expect(logoHeaders.get("X-CSRF-Token")).toBe("csrf-upload-token");
    expect(logoHeaders.has("Content-Type")).toBe(false);
    expect((logoInit as RequestInit).body).toBeInstanceOf(FormData);
    expect(((logoInit as RequestInit).body as FormData).get("file")).toBe(
      pngFile,
    );

    const sigAsset = { id: "11", url: "/api/v1/settings/assets/11" };
    const sigFetch = mockSuccess({ asset: sigAsset });
    const jpegFile = new File([createJpegBytes()], "signature.jpg", {
      type: "image/jpeg",
    });

    const sigResult = await uploadCompanySignature(jpegFile);
    expect(sigResult.data).toEqual({ asset: sigAsset });

    const [sigUrl, sigInit] = sigFetch.mock.calls[0];
    const sigHeaders = new Headers((sigInit as RequestInit).headers);
    expect(sigUrl).toBe("/api/v1/settings/company/signature");
    expect(sigHeaders.has("Content-Type")).toBe(false);
    expect(((sigInit as RequestInit).body as FormData).get("file")).toBe(
      jpegFile,
    );
  });

  it("rejects invalid, oversized, empty, or spoofed upload files before calling fetch", async () => {
    setCsrfToken("csrf-upload-token");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const emptyPng = new File([], "empty.png", { type: "image/png" });
    const oversizedPng = new File(
      [createPngBytes(MAX_COMPANY_ASSET_BYTES + 1)],
      "oversized.png",
      { type: "image/png" },
    );
    const svgFile = new File(["<svg/>"], "logo.svg", {
      type: "image/svg+xml",
    });
    const spoofedPng = new File(["not-really-a-png"], "fake.png", {
      type: "image/png",
    });
    const spoofedJpeg = new File(["not-really-a-jpeg"], "fake.jpg", {
      type: "image/jpeg",
    });

    for (const invalidFile of [
      emptyPng,
      oversizedPng,
      svgFile,
      spoofedPng,
      spoofedJpeg,
    ]) {
      await expect(uploadCompanyLogo(invalidFile)).rejects.toMatchObject({
        kind: "configuration",
        code: "INVALID_FILE",
      });
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid asset URL returned by upload response validation", async () => {
    setCsrfToken("csrf-upload-token");
    mockSuccess({
      asset: {
        id: "10",
        url: "https://cdn.evil.example.com/logo.png",
      },
    });

    const pngFile = new File([createPngBytes()], "logo.png", {
      type: "image/png",
    });

    await expect(uploadCompanyLogo(pngFile)).rejects.toMatchObject({
      kind: "invalid-response",
      code: "INVALID_RESPONSE",
    });
  });

  it("retrieves and updates billing settings and handles 409 conflicts", async () => {
    mockSuccess({ billing: validBilling });
    expect((await getBillingSettings()).data).toEqual({
      billing: validBilling,
    });

    setCsrfToken("csrf-settings-token");
    const putMock = mockSuccess({ billing: validBilling });
    expect((await updateBillingSettings(validBilling)).data).toEqual({
      billing: validBilling,
    });
    expect(putMock).toHaveBeenCalledWith(
      "/api/v1/settings/billing",
      expect.objectContaining({ method: "PUT" }),
    );

    const conflictMock = mockFailure(409, "DUPLICATE_RECORD");
    await expect(updateBillingSettings(validBilling)).rejects.toMatchObject({
      kind: "http",
      status: 409,
      code: "DUPLICATE_RECORD",
    });
    expect(conflictMock).toHaveBeenCalledTimes(1);
  });

  it("supports bank CRUD and atomic default selection", async () => {
    setCsrfToken("csrf-settings-token");

    mockSuccess({ banks: [validBank] });
    expect((await getBankAccounts()).data).toEqual({ banks: [validBank] });

    const createMock = mockSuccess({ bank: validBank }, 201);
    const created = await createBankAccount(validBankInput);
    expect(created.status).toBe(201);
    expect(created.data).toEqual({ bank: validBank });
    expect(createMock).toHaveBeenCalledWith(
      "/api/v1/settings/banks",
      expect.objectContaining({ method: "POST" }),
    );

    const updateMock = mockSuccess({
      bank: { ...validBank, branch: "Mumbai" },
    });
    const updated = await updateBankAccount("1", {
      ...validBankInput,
      branch: "Mumbai",
    });
    expect(updated.data.bank.branch).toBe("Mumbai");
    expect(updateMock).toHaveBeenCalledWith(
      "/api/v1/settings/banks/1",
      expect.objectContaining({ method: "PUT" }),
    );

    const defaultBank = { ...validBank, id: "2", isDefault: true };
    const defaultMock = mockSuccess({ bank: defaultBank });
    const defaultResult = await setDefaultBankAccount("2");
    expect(defaultResult.data).toEqual({ bank: defaultBank });
    expect(defaultMock).toHaveBeenCalledWith(
      "/api/v1/settings/banks/2/default",
      expect.objectContaining({
        method: "PUT",
        body: "{}",
      }),
    );
    expect(
      new Headers((defaultMock.mock.calls[0][1] as RequestInit).headers).get(
        "X-CSRF-Token",
      ),
    ).toBe("csrf-settings-token");

    const deleteMock = mockSuccess({});
    const deleted = await deleteBankAccount("1");
    expect(deleted.data).toEqual({});
    expect(deleteMock).toHaveBeenCalledWith(
      "/api/v1/settings/banks/1",
      expect.objectContaining({ method: "DELETE", body: "{}" }),
    );
  });

  it("rejects unsafe bank identifiers before sending requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(setDefaultBankAccount("../2")).rejects.toMatchObject({
      kind: "configuration",
      code: "INVALID_ENDPOINT",
    });

    await expect(deleteBankAccount("")).rejects.toMatchObject({
      kind: "configuration",
      code: "INVALID_ENDPOINT",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retrieves and updates tax settings", async () => {
    mockSuccess({ tax: null });
    expect((await getTaxSettings()).data).toEqual({ tax: null });

    setCsrfToken("csrf-settings-token");
    const putMock = mockSuccess({ tax: validTax });
    expect((await updateTaxSettings(validTax)).data).toEqual({ tax: validTax });
    expect(putMock).toHaveBeenCalledWith(
      "/api/v1/settings/tax",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  it("preserves SMTP password secrecy, omits absent password on update, and sends test emails", async () => {
    mockSuccess({ email: validEmailResponse });
    expect((await getEmailSettings()).data).toEqual({
      email: validEmailResponse,
    });

    setCsrfToken("csrf-settings-token");

    const putWithoutPasswordMock = mockSuccess({
      email: { ...validEmailResponse, encryption: "STARTTLS" },
    });
    const savedWithoutPassword = await updateEmailSettings({
      host: validEmailInput.host,
      port: validEmailInput.port,
      encryption: "STARTTLS",
      username: validEmailInput.username,
      fromName: validEmailInput.fromName,
      fromEmail: validEmailInput.fromEmail,
    });
    expect(savedWithoutPassword.data.email.encryption).toBe("STARTTLS");
    const sentBodyWithoutPassword = JSON.parse(
      (putWithoutPasswordMock.mock.calls[0][1] as RequestInit).body as string,
    ) as Record<string, unknown>;
    expect("password" in sentBodyWithoutPassword).toBe(false);

    const putWithPasswordMock = mockSuccess({
      email: { ...validEmailResponse, encryption: "TLS" },
    });
    await updateEmailSettings({
      ...validEmailInput,
      encryption: "TLS",
    });
    const sentBodyWithPassword = JSON.parse(
      (putWithPasswordMock.mock.calls[0][1] as RequestInit).body as string,
    ) as Record<string, unknown>;
    expect(sentBodyWithPassword.password).toBe("  smtp-secret-value  ");

    mockSuccess({
      email: {
        ...validEmailResponse,
        password: "disclosed-server-secret",
      },
    });
    await expect(getEmailSettings()).rejects.toMatchObject({
      kind: "invalid-response",
      code: "INVALID_RESPONSE",
    });

    const testEmailMock = mockSuccess({ sent: true });
    const testResult = await sendTestEmail({ recipient: "verify@example.com" });
    expect(testResult.data).toEqual({ sent: true });
    expect(testEmailMock).toHaveBeenCalledWith(
      "/api/v1/settings/email/test",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ recipient: "verify@example.com" }),
      }),
    );
  });

  it("preserves validation error envelopes and maps safe field errors", async () => {
    setCsrfToken("csrf-settings-token");
    mockFailure(422, "VALIDATION_ERROR", [
      { field: "gstin", message: "Backend raw error message" },
      { field: "internalField", message: "Should be ignored" },
    ]);

    let caughtError: unknown;
    try {
      await updateCompanySettings(validCompany);
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toMatchObject({
      kind: "http",
      status: 422,
      code: "VALIDATION_ERROR",
      requestId,
    });

    expect(
      getSafeValidationFieldErrors(caughtError, {
        gstin: "Enter a valid 15-character GSTIN.",
        legalName: "Enter the legal business name.",
      }),
    ).toEqual([
      {
        field: "gstin",
        message: "Enter a valid 15-character GSTIN.",
      },
    ]);
  });

  it("notifies session failure listeners on 401 and 403 CSRF failures and cancels stale generations", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToSessionFailures(listener);

    try {
      setCsrfToken("csrf-settings-token");
      mockFailure(403, "CSRF_INVALID");

      await expect(updateTaxSettings(validTax)).rejects.toMatchObject({
        kind: "http",
        status: 403,
        code: "CSRF_INVALID",
      });

      expect(listener).toHaveBeenCalledTimes(1);

      let resolvePending!: (response: Response) => void;
      vi.stubGlobal(
        "fetch",
        vi.fn(
          () =>
            new Promise<Response>((resolve) => {
              resolvePending = resolve;
            }),
        ),
      );

      const staleGeneration = getSessionGeneration();
      const pending = getCompanySettings();
      advanceSessionGeneration();
      expect(getSessionGeneration()).toBeGreaterThan(staleGeneration);

      resolvePending(
        new Response(
          JSON.stringify({
            success: true,
            message: "Success",
            data: { company: validCompany },
            requestId,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

      await expect(pending).rejects.toMatchObject({
        kind: "cancelled",
        code: "REQUEST_CANCELLED",
      });
    } finally {
      unsubscribe();
    }
  });

  it("supports AbortSignal cancellation, rejects invalid responses, and never retries mutations", async () => {
    setCsrfToken("csrf-settings-token");

    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, options: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          options.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
      }),
    );

    const request = getBankAccounts(controller.signal);
    controller.abort();
    await expect(request).rejects.toMatchObject({
      kind: "cancelled",
      code: "REQUEST_CANCELLED",
    });

    mockSuccess({ banks: [{ ...validBank, accountNumber: 123456 }] });
    await expect(getBankAccounts()).rejects.toMatchObject({
      kind: "invalid-response",
      code: "INVALID_RESPONSE",
    });

    const failingMutationFetch = mockFailure(503, "SERVICE_UNAVAILABLE", [], {
      "Retry-After": "15",
    });
    await expect(
      sendTestEmail({ recipient: "verify@example.com" }),
    ).rejects.toMatchObject({
      kind: "http",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      retryAfterMs: 15000,
    });
    expect(failingMutationFetch).toHaveBeenCalledTimes(1);
  });
});
