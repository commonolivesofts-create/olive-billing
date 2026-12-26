import { z } from "zod";

export const MASTER_KINDS = ["customers", "services", "tax-rates"] as const;
export type MasterKind = (typeof MASTER_KINDS)[number];

export const CUSTOMER_GST_TYPE_VALUES = [
  "REGISTERED",
  "UNREGISTERED",
  "COMPOSITION",
  "SEZ",
  "EXPORT",
] as const;
export type CustomerGstType = (typeof CUSTOMER_GST_TYPE_VALUES)[number];

export const SERVICE_CATEGORY_VALUES = [
  "SOFTWARE",
  "AMC",
  "SUBSCRIPTION",
  "CONSULTING",
  "OTHER",
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORY_VALUES)[number];

export const TAX_TREATMENT_VALUES = [
  "TAXABLE",
  "EXEMPT",
  "NIL_RATED",
  "ZERO_RATED",
  "NON_GST",
] as const;
export type TaxTreatment = (typeof TAX_TREATMENT_VALUES)[number];

export const MASTER_STATUS_VALUES = ["active", "inactive", "all"] as const;
export type MasterListStatus = (typeof MASTER_STATUS_VALUES)[number];

export const MASTER_SORT_FIELDS = [
  "name",
  "id",
  "createdAt",
  "updatedAt",
  "code",
  "effectiveFrom",
] as const;
export type MasterSortField = (typeof MASTER_SORT_FIELDS)[number];

export const MASTER_SORT_ORDERS = ["asc", "desc"] as const;
export type MasterSortOrder = (typeof MASTER_SORT_ORDERS)[number];

const MASTER_ID_PATTERN = /^[1-9][0-9]{0,19}$/;
const UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const masterIdSchema = z
  .string()
  .regex(MASTER_ID_PATTERN, "Invalid identifier")
  .refine((value) => {
    try {
      return BigInt(value) <= 18446744073709551615n;
    } catch {
      return false;
    }
  }, "Invalid identifier");

const utcTimestampSchema = z.string().regex(UTC_TIMESTAMP_PATTERN);
const currencySchema = z.string().regex(CURRENCY_PATTERN);

const metadataFields = {
  id: masterIdSchema,
  active: z.boolean(),
  createdAt: utcTimestampSchema,
  updatedAt: utcTimestampSchema,
};

const trimmedText = (max: number) => z.string().trim().min(1).max(max);
const nullableTrimmedText = (max: number) => trimmedText(max).nullable();
const emailSchema = z.string().trim().pipe(z.email().max(254));

const decimalString = (integerDigits: number, decimalDigits: number) =>
  z
    .string()
    .regex(
      new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${decimalDigits}})?$`),
      "Invalid decimal amount",
    );

const customerFields = {
  name: trimmedText(200),
  contact: nullableTrimmedText(150),
  email: emailSchema.nullable(),
  phone: nullableTrimmedText(30),
  address: trimmedText(1000),
  country: z.string().regex(COUNTRY_PATTERN),
  state: trimmedText(100),
  pin: nullableTrimmedText(16),
  gstin: z.string().regex(GSTIN_PATTERN).nullable(),
  gstType: z.enum(CUSTOMER_GST_TYPE_VALUES),
  currency: currencySchema,
  dueDays: z.number().int().min(0).max(365),
};

export const customerInputSchema = z
  .strictObject(customerFields)
  .superRefine((value, ctx) => {
    if (
      ["REGISTERED", "COMPOSITION", "SEZ"].includes(value.gstType) &&
      !value.gstin
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["gstin"],
        message: "GSTIN is required for this GST registration type.",
      });
    }

    if (
      value.country === "IN" &&
      value.pin !== null &&
      !/^\d{6}$/.test(value.pin)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["pin"],
        message: "Indian PIN must contain six digits.",
      });
    }
  });

export const customerSchema = z.strictObject({
  ...metadataFields,
  customerCode: z.string().regex(/^CUS-[0-9A-F-]{36}$/),
  ...customerFields,
});

const serviceFields = {
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
    .transform((value) => value.toUpperCase()),
  name: trimmedText(200),
  description: trimmedText(2000),
  category: z.enum(SERVICE_CATEGORY_VALUES).nullable(),
  sac: z
    .string()
    .regex(/^\d{4,6}$/)
    .nullable(),
  unit: trimmedText(50),
  rate: decimalString(14, 6),
  currency: currencySchema,
  taxRateId: masterIdSchema.nullable(),
};

export const serviceInputSchema = z.strictObject(serviceFields);

export const serviceSchema = z.strictObject({
  ...metadataFields,
  ...serviceFields,
});

const taxRateFields = {
  name: trimmedText(150),
  treatment: z.enum(TAX_TREATMENT_VALUES),
  gstPercent: decimalString(3, 6).refine(
    (value) => Number(value) <= 100,
    "GST percentage must be between 0 and 100",
  ),
  effectiveFrom: z.iso
    .date()
    .refine((value) => value >= "1000-01-01", "Date out of range"),
  effectiveTo: z.iso
    .date()
    .refine((value) => value >= "1000-01-01", "Date out of range")
    .nullable(),
};

export const taxRateInputSchema = z
  .strictObject(taxRateFields)
  .superRefine((value, ctx) => {
    if (value.treatment !== "TAXABLE" && Number(value.gstPercent) !== 0) {
      ctx.addIssue({
        code: "custom",
        path: ["gstPercent"],
        message: "Non-taxable treatment requires zero percent.",
      });
    }

    if (value.effectiveTo && value.effectiveTo < value.effectiveFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["effectiveTo"],
        message: "End date must not precede start date.",
      });
    }
  });

export const taxRateSchema = z.strictObject({
  ...metadataFields,
  ...taxRateFields,
});

export const masterStatusInputSchema = z.strictObject({
  active: z.boolean(),
});

export const masterListQuerySchema = z.strictObject({
  page: z.number().int().min(1).max(1_000_000),
  limit: z.number().int().min(1).max(100),
  search: z.string().trim().max(200),
  status: z.enum(MASTER_STATUS_VALUES),
  sortBy: z.enum(MASTER_SORT_FIELDS),
  sortOrder: z.enum(MASTER_SORT_ORDERS),
});

export interface MasterListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: MasterListStatus;
  sortBy?: MasterSortField;
  sortOrder?: MasterSortOrder;
}

export type CustomerInput = z.infer<typeof customerInputSchema>;
export type Customer = z.infer<typeof customerSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type Service = z.infer<typeof serviceSchema>;
export type TaxRateInput = z.infer<typeof taxRateInputSchema>;
export type TaxRate = z.infer<typeof taxRateSchema>;
export type MasterStatusInput = z.infer<typeof masterStatusInputSchema>;
export type MasterRecord = Customer | Service | TaxRate;
