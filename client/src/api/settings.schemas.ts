import { z } from "zod";

import { apiIdentifierSchema } from "./schemas";

export const MAX_COMPANY_ASSET_BYTES = 2 * 1024 * 1024;

export const ALLOWED_COMPANY_ASSET_MIME_TYPES = [
  "image/png",
  "image/jpeg",
] as const;

export const GST_REGISTRATION_STATUS_VALUES = [
  "REGISTERED",
  "UNREGISTERED",
] as const;

export const IRN_APPLICABILITY_VALUES = [
  "PENDING_CONFIRMATION",
  "APPLICABLE",
  "NOT_APPLICABLE",
] as const;

export const EXPORT_TAX_TREATMENT_VALUES = [
  "PENDING_CONFIRMATION",
  "LUT_WITHOUT_IGST",
  "IGST_PAID",
  "NOT_APPLICABLE",
] as const;

export const SMTP_ENCRYPTION_VALUES = ["STARTTLS", "TLS"] as const;

const SETTINGS_ASSET_URL_PREFIX = "/api/v1/settings/assets/";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const INDIAN_PIN_PATTERN = /^\d{6}$/;
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const FINANCIAL_YEAR_PATTERN = /^20\d{2}-\d{2}$/;
const BILLING_PREFIX_PATTERN = /^[A-Z0-9/-]{1,12}$/;
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;
const ACCOUNT_NUMBER_PATTERN = /^[0-9]{6,34}$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ASSET_SEGMENT_PATTERN = /^[A-Za-z0-9_-][A-Za-z0-9._~-]*$/;

const trimmedRequiredString = (max: number) =>
  z.string().trim().min(1).max(max);
const trimmedNullableString = (max: number) =>
  z.string().trim().max(max).nullable();
const emailStringSchema = z.email().max(254);

function isSafeSameOriginAssetUrl(url: string): boolean {
  if (!url.startsWith(SETTINGS_ASSET_URL_PREFIX)) {
    return false;
  }

  const suffix = url.slice(SETTINGS_ASSET_URL_PREFIX.length);
  if (!suffix) {
    return false;
  }

  return suffix
    .split("/")
    .every(
      (segment) =>
        ASSET_SEGMENT_PATTERN.test(segment) &&
        segment !== "." &&
        segment !== "..",
    );
}

export const companyAssetSchema = z.strictObject({
  id: apiIdentifierSchema,
  url: z.string().min(1).refine(isSafeSameOriginAssetUrl, {
    message: "Asset URL must be a controlled same-origin endpoint.",
  }),
});

export const companyAssetDataSchema = z.strictObject({
  asset: companyAssetSchema,
});

export const companySettingsSchema = z
  .strictObject({
    legalName: trimmedRequiredString(200),
    billingAddress: trimmedRequiredString(1000),
    state: trimmedRequiredString(100),
    pin: trimmedRequiredString(16),
    country: z.string().regex(COUNTRY_CODE_PATTERN),
    gstRegistrationStatus: z.enum(GST_REGISTRATION_STATUS_VALUES),
    gstin: z.string().regex(GSTIN_PATTERN).nullable(),
    pan: z.string().regex(PAN_PATTERN).nullable(),
    cin: trimmedNullableString(21),
    email: emailStringSchema,
    phone: trimmedNullableString(30),
    logoAssetId: apiIdentifierSchema.nullable(),
    signatureAssetId: apiIdentifierSchema.nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.gstRegistrationStatus === "REGISTERED" && !value.gstin) {
      ctx.addIssue({
        code: "custom",
        path: ["gstin"],
        message:
          "GSTIN is required when GST registration status is REGISTERED.",
      });
    }

    if (value.country === "IN" && !INDIAN_PIN_PATTERN.test(value.pin)) {
      ctx.addIssue({
        code: "custom",
        path: ["pin"],
        message: "Six-digit PIN is required for country IN.",
      });
    }

    if (value.gstin && value.pan && value.gstin.slice(2, 12) !== value.pan) {
      ctx.addIssue({
        code: "custom",
        path: ["pan"],
        message: "PAN does not match GSTIN.",
      });
    }
  });

export const companyGetDataSchema = z.strictObject({
  company: companySettingsSchema.nullable(),
});

export const companyDataSchema = z.strictObject({
  company: companySettingsSchema,
});

const billingPrefixSchema = z.string().regex(BILLING_PREFIX_PATTERN);

export const billingSettingsSchema = z
  .strictObject({
    financialYear: z.string().regex(FINANCIAL_YEAR_PATTERN),
    invoicePrefix: billingPrefixSchema,
    startingNumber: z.number().int().min(1).max(999999999),
    padding: z.number().int().min(1).max(9),
    creditNotePrefix: billingPrefixSchema,
    debitNotePrefix: billingPrefixSchema,
    dueDays: z.number().int().min(0).max(365),
    currency: z.string().regex(CURRENCY_CODE_PATTERN),
    terms: z.string().max(4000),
    notes: z.string().max(4000),
    invoiceFooter: z.string().max(2000),
  })
  .superRefine((value, ctx) => {
    const startYear = Number(value.financialYear.slice(2, 4));
    const endYear = Number(value.financialYear.slice(5));

    if (endYear !== (startYear + 1) % 100) {
      ctx.addIssue({
        code: "custom",
        path: ["financialYear"],
        message: "Invalid financial year.",
      });
    }

    for (const key of [
      "invoicePrefix",
      "creditNotePrefix",
      "debitNotePrefix",
    ] as const) {
      const sequenceLength = Math.max(
        value.padding,
        String(value.startingNumber).length,
      );
      const totalLength = value[key].length + 1 + 7 + 1 + sequenceLength;

      if (totalLength > 16) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Generated document number exceeds 16 characters.",
        });
      }
    }
  });

export const billingGetDataSchema = z.strictObject({
  billing: billingSettingsSchema.nullable(),
});

export const billingDataSchema = z.strictObject({
  billing: billingSettingsSchema,
});

export const bankAccountInputSchema = z.strictObject({
  bankName: trimmedRequiredString(150),
  accountHolder: trimmedRequiredString(200),
  accountNumber: z.string().regex(ACCOUNT_NUMBER_PATTERN),
  ifsc: z.string().regex(IFSC_PATTERN),
  swift: trimmedNullableString(11),
  branch: trimmedRequiredString(150),
  upiId: trimmedNullableString(100),
  isDefault: z.boolean(),
});

export const bankAccountSchema = z.strictObject({
  id: apiIdentifierSchema,
  ...bankAccountInputSchema.shape,
});

export const bankListDataSchema = z
  .strictObject({
    banks: z.array(bankAccountSchema),
  })
  .refine((data) => data.banks.filter((bank) => bank.isDefault).length <= 1, {
    message: "At most one default bank account is allowed.",
    path: ["banks"],
  });

export const bankDataSchema = z.strictObject({
  bank: bankAccountSchema,
});

export const bankDeleteDataSchema = z.strictObject({});

export const taxSettingsSchema = z
  .strictObject({
    irnApplicability: z.enum(IRN_APPLICABILITY_VALUES),
    lutReference: trimmedNullableString(100),
    lutValidFrom: z.iso.date().nullable(),
    lutValidTo: z.iso.date().nullable(),
    exportTaxTreatment: z.enum(EXPORT_TAX_TREATMENT_VALUES),
  })
  .superRefine((value, ctx) => {
    if (
      value.exportTaxTreatment === "LUT_WITHOUT_IGST" &&
      (!value.lutReference || !value.lutValidFrom || !value.lutValidTo)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["lutReference"],
        message: "LUT reference and validity dates are required.",
      });
    }

    if (
      value.lutValidFrom &&
      value.lutValidTo &&
      value.lutValidFrom > value.lutValidTo
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["lutValidTo"],
        message: "LUT end date must not precede start date.",
      });
    }
  });

export const taxGetDataSchema = z.strictObject({
  tax: taxSettingsSchema.nullable(),
});

export const taxDataSchema = z.strictObject({
  tax: taxSettingsSchema,
});

export const emailSettingsInputSchema = z.strictObject({
  host: trimmedRequiredString(253),
  port: z.number().int().min(1).max(65535),
  encryption: z.enum(SMTP_ENCRYPTION_VALUES),
  username: trimmedRequiredString(254),
  password: z.string().min(1).max(1024).optional(),
  fromName: trimmedRequiredString(150),
  fromEmail: emailStringSchema,
});

export const emailSettingsSchema = z.strictObject({
  host: trimmedRequiredString(253),
  port: z.number().int().min(1).max(65535),
  encryption: z.enum(SMTP_ENCRYPTION_VALUES),
  username: trimmedRequiredString(254),
  fromName: trimmedRequiredString(150),
  fromEmail: emailStringSchema,
  hasPassword: z.boolean(),
});

export const emailGetDataSchema = z.strictObject({
  email: emailSettingsSchema.nullable(),
});

export const emailDataSchema = z.strictObject({
  email: emailSettingsSchema,
});

export const testEmailRequestSchema = z.strictObject({
  recipient: emailStringSchema,
});

export const testEmailDataSchema = z.strictObject({
  sent: z.literal(true),
});

export type CompanyAsset = z.infer<typeof companyAssetSchema>;
export type CompanyAssetData = z.infer<typeof companyAssetDataSchema>;
export type CompanySettings = z.infer<typeof companySettingsSchema>;
export type CompanyGetData = z.infer<typeof companyGetDataSchema>;
export type CompanyData = z.infer<typeof companyDataSchema>;

export type BillingSettings = z.infer<typeof billingSettingsSchema>;
export type BillingGetData = z.infer<typeof billingGetDataSchema>;
export type BillingData = z.infer<typeof billingDataSchema>;

export type BankAccountInput = z.infer<typeof bankAccountInputSchema>;
export type BankAccount = z.infer<typeof bankAccountSchema>;
export type BankListData = z.infer<typeof bankListDataSchema>;
export type BankData = z.infer<typeof bankDataSchema>;
export type BankDeleteData = z.infer<typeof bankDeleteDataSchema>;

export type TaxSettings = z.infer<typeof taxSettingsSchema>;
export type TaxGetData = z.infer<typeof taxGetDataSchema>;
export type TaxData = z.infer<typeof taxDataSchema>;

export type SmtpEncryption = (typeof SMTP_ENCRYPTION_VALUES)[number];
export type EmailSettingsInput = z.infer<typeof emailSettingsInputSchema>;
export type EmailSettings = z.infer<typeof emailSettingsSchema>;
export type EmailGetData = z.infer<typeof emailGetDataSchema>;
export type EmailData = z.infer<typeof emailDataSchema>;

export type TestEmailRequest = z.infer<typeof testEmailRequestSchema>;
export type TestEmailData = z.infer<typeof testEmailDataSchema>;
