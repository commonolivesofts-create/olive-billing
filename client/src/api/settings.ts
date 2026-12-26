import { apiGet, apiRequest } from "./client";
import { ApiError } from "./errors";
import {
  ALLOWED_COMPANY_ASSET_MIME_TYPES,
  bankDataSchema,
  bankDeleteDataSchema,
  bankListDataSchema,
  billingDataSchema,
  billingGetDataSchema,
  companyAssetDataSchema,
  companyDataSchema,
  companyGetDataSchema,
  emailDataSchema,
  emailGetDataSchema,
  MAX_COMPANY_ASSET_BYTES,
  taxDataSchema,
  taxGetDataSchema,
  testEmailDataSchema,
  type BankAccountInput,
  type BillingSettings,
  type CompanySettings,
  type EmailSettingsInput,
  type TaxSettings,
  type TestEmailRequest,
} from "./settings.schemas";

const PNG_MAGIC_BYTES = [137, 80, 78, 71, 13, 10, 26, 10] as const;
const BANK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function assertValidBankId(bankId: string, method: "PUT" | "DELETE"): string {
  if (!BANK_ID_PATTERN.test(bankId)) {
    throw new ApiError("Invalid bank account identifier.", {
      kind: "configuration",
      method,
      code: "INVALID_ENDPOINT",
    });
  }

  return bankId;
}

function toBankPayload(bank: BankAccountInput): BankAccountInput {
  return {
    bankName: bank.bankName,
    accountHolder: bank.accountHolder,
    accountNumber: bank.accountNumber,
    ifsc: bank.ifsc,
    swift: bank.swift,
    branch: bank.branch,
    upiId: bank.upiId,
    isDefault: bank.isDefault,
  };
}

function hasPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 24 &&
    PNG_MAGIC_BYTES.every((byte, index) => bytes[index] === byte)
  );
}

function hasJpegSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[bytes.length - 2] === 255 &&
    bytes[bytes.length - 1] === 217
  );
}

async function assertValidCompanyAssetFile(file: File): Promise<void> {
  if (typeof File === "undefined" || !(file instanceof File)) {
    throw new ApiError("A PNG or JPEG image file is required.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_FILE",
    });
  }

  if (file.size === 0) {
    throw new ApiError("Image file must not be empty.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_FILE",
    });
  }

  if (file.size > MAX_COMPANY_ASSET_BYTES) {
    throw new ApiError("Image must be 2 MiB or smaller.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_FILE",
    });
  }

  if (
    !ALLOWED_COMPANY_ASSET_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_COMPANY_ASSET_MIME_TYPES)[number],
    )
  ) {
    throw new ApiError("Only PNG or JPEG images are allowed.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_FILE",
    });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const matchesMime =
    (file.type === "image/png" && hasPngSignature(bytes)) ||
    (file.type === "image/jpeg" && hasJpegSignature(bytes));

  if (!matchesMime) {
    throw new ApiError("Only PNG or JPEG images are allowed.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_FILE",
    });
  }
}

async function uploadCompanyAsset(
  endpoint: "/settings/company/logo" | "/settings/company/signature",
  file: File,
  signal?: AbortSignal,
) {
  await assertValidCompanyAssetFile(file);

  const formData = new FormData();
  formData.append("file", file);

  return apiRequest(endpoint, companyAssetDataSchema, {
    method: "POST",
    body: formData,
    signal,
  });
}

export function getCompanySettings(signal?: AbortSignal) {
  return apiGet("/settings/company", companyGetDataSchema, {
    signal,
  });
}

export function updateCompanySettings(
  company: CompanySettings,
  signal?: AbortSignal,
) {
  return apiRequest("/settings/company", companyDataSchema, {
    method: "PUT",
    body: {
      legalName: company.legalName,
      billingAddress: company.billingAddress,
      state: company.state,
      pin: company.pin,
      country: company.country,
      gstRegistrationStatus: company.gstRegistrationStatus,
      gstin: company.gstin,
      pan: company.pan,
      cin: company.cin,
      email: company.email,
      phone: company.phone,
      logoAssetId: company.logoAssetId,
      signatureAssetId: company.signatureAssetId,
    },
    signal,
  });
}

export function uploadCompanyLogo(file: File, signal?: AbortSignal) {
  return uploadCompanyAsset("/settings/company/logo", file, signal);
}

export function uploadCompanySignature(file: File, signal?: AbortSignal) {
  return uploadCompanyAsset("/settings/company/signature", file, signal);
}

export function getBillingSettings(signal?: AbortSignal) {
  return apiGet("/settings/billing", billingGetDataSchema, {
    signal,
  });
}

export function updateBillingSettings(
  billing: BillingSettings,
  signal?: AbortSignal,
) {
  return apiRequest("/settings/billing", billingDataSchema, {
    method: "PUT",
    body: {
      financialYear: billing.financialYear,
      invoicePrefix: billing.invoicePrefix,
      startingNumber: billing.startingNumber,
      padding: billing.padding,
      creditNotePrefix: billing.creditNotePrefix,
      debitNotePrefix: billing.debitNotePrefix,
      dueDays: billing.dueDays,
      currency: billing.currency,
      terms: billing.terms,
      notes: billing.notes,
      invoiceFooter: billing.invoiceFooter,
    },
    signal,
  });
}

export function getBankAccounts(signal?: AbortSignal) {
  return apiGet("/settings/banks", bankListDataSchema, {
    signal,
  });
}

export function createBankAccount(
  bank: BankAccountInput,
  signal?: AbortSignal,
) {
  return apiRequest("/settings/banks", bankDataSchema, {
    method: "POST",
    body: toBankPayload(bank),
    signal,
  });
}

export async function updateBankAccount(
  bankId: string,
  bank: BankAccountInput,
  signal?: AbortSignal,
) {
  const validId = assertValidBankId(bankId, "PUT");

  return apiRequest(`/settings/banks/${validId}`, bankDataSchema, {
    method: "PUT",
    body: toBankPayload(bank),
    signal,
  });
}

export async function deleteBankAccount(bankId: string, signal?: AbortSignal) {
  const validId = assertValidBankId(bankId, "DELETE");

  return apiRequest(`/settings/banks/${validId}`, bankDeleteDataSchema, {
    method: "DELETE",
    body: {},
    signal,
  });
}

export async function setDefaultBankAccount(
  bankId: string,
  signal?: AbortSignal,
) {
  const validId = assertValidBankId(bankId, "PUT");

  return apiRequest(`/settings/banks/${validId}/default`, bankDataSchema, {
    method: "PUT",
    body: {},
    signal,
  });
}

export function getTaxSettings(signal?: AbortSignal) {
  return apiGet("/settings/tax", taxGetDataSchema, {
    signal,
  });
}

export function updateTaxSettings(tax: TaxSettings, signal?: AbortSignal) {
  return apiRequest("/settings/tax", taxDataSchema, {
    method: "PUT",
    body: {
      irnApplicability: tax.irnApplicability,
      lutReference: tax.lutReference,
      lutValidFrom: tax.lutValidFrom,
      lutValidTo: tax.lutValidTo,
      exportTaxTreatment: tax.exportTaxTreatment,
    },
    signal,
  });
}

export function getEmailSettings(signal?: AbortSignal) {
  return apiGet("/settings/email", emailGetDataSchema, {
    signal,
  });
}

export function updateEmailSettings(
  email: EmailSettingsInput,
  signal?: AbortSignal,
) {
  return apiRequest("/settings/email", emailDataSchema, {
    method: "PUT",
    body: {
      host: email.host,
      port: email.port,
      encryption: email.encryption,
      username: email.username,
      ...(email.password !== undefined ? { password: email.password } : {}),
      fromName: email.fromName,
      fromEmail: email.fromEmail,
    },
    signal,
  });
}

export function sendTestEmail(request: TestEmailRequest, signal?: AbortSignal) {
  return apiRequest("/settings/email/test", testEmailDataSchema, {
    method: "POST",
    body: {
      recipient: request.recipient,
    },
    signal,
  });
}
