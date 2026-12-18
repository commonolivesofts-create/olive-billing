import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
const nullableText = (max: number) => text(max).nullable();
const currency = z.string().regex(/^[A-Z]{3}$/);
export const masterId = z.string().regex(/^[1-9][0-9]{0,19}$/)
  .refine(value => /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n, "Invalid identifier");
const decimal = (integerDigits: number, decimalDigits: number) =>
  z.string().regex(new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${decimalDigits}})?$`), "Invalid decimal amount");

export const customerSchema = z.strictObject({
  name: text(200),
  contact: nullableText(150),
  email: z.string().trim().pipe(z.email().max(254)).nullable(),
  phone: nullableText(30),
  address: text(1000),
  country: z.string().regex(/^[A-Z]{2}$/),
  state: text(100),
  pin: nullableText(16),
  gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/).nullable(),
  gstType: z.enum(["REGISTERED", "UNREGISTERED", "COMPOSITION", "SEZ", "EXPORT"]),
  currency,
  dueDays: z.number().int().min(0).max(365),
}).superRefine((value, ctx) => {
  if (["REGISTERED", "COMPOSITION", "SEZ"].includes(value.gstType) && !value.gstin)
    ctx.addIssue({ code: "custom", path: ["gstin"], message: "GSTIN is required for this registration type" });
  if (value.country === "IN" && value.pin !== null && !/^\d{6}$/.test(value.pin))
    ctx.addIssue({ code: "custom", path: ["pin"], message: "Indian PIN must contain six digits" });
});

export const serviceSchema = z.strictObject({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform(value => value.toUpperCase()),
  name: text(200),
  description: text(2000),
  category: z.enum(["SOFTWARE", "AMC", "SUBSCRIPTION", "CONSULTING", "OTHER"]).nullable(),
  sac: z.string().regex(/^\d{4,6}$/).nullable(),
  unit: text(50),
  rate: decimal(14, 6),
  currency,
  taxRateId: masterId.nullable(),
});

export const taxRateSchema = z.strictObject({
  name: text(150),
  treatment: z.enum(["TAXABLE", "EXEMPT", "NIL_RATED", "ZERO_RATED", "NON_GST"]),
  gstPercent: decimal(3, 6).refine(value => Number(value) <= 100, "GST percentage must be between 0 and 100"),
  effectiveFrom: z.iso.date().refine(value => value >= "1000-01-01", "Date out of range"),
  effectiveTo: z.iso.date().refine(value => value >= "1000-01-01", "Date out of range").nullable(),
}).superRefine((value, ctx) => {
  if (value.treatment !== "TAXABLE" && Number(value.gstPercent) !== 0)
    ctx.addIssue({ code: "custom", path: ["gstPercent"], message: "Non-taxable treatment requires zero percent" });
  if (value.effectiveTo && value.effectiveTo < value.effectiveFrom)
    ctx.addIssue({ code: "custom", path: ["effectiveTo"], message: "End date must not precede start date" });
});

export const statusSchema = z.strictObject({ active: z.boolean() });
const positiveInteger = (max: number) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().min(1).max(max));
export const listSchema = z.strictObject({
  page: positiveInteger(1000000).default(1),
  limit: positiveInteger(100).default(25),
  search: z.string().trim().max(200).default(""),
  status: z.enum(["active", "inactive", "all"]).default("active"),
  sortBy: z.enum(["name", "id", "createdAt", "updatedAt", "code", "effectiveFrom"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});
export type ListQuery = z.infer<typeof listSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type TaxRateInput = z.infer<typeof taxRateSchema>;
