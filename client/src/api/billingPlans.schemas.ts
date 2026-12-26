import { z } from "zod";
import {
  INVOICE_STATUSES,
  INVOICE_TAX_TREATMENTS,
  invoiceDraftLineInputSchema,
} from "./invoices.schemas";
import { masterIdSchema } from "./masters.schemas";
import { apiPaginationSchema } from "./schemas";

export const BILLING_PLAN_FREQUENCIES = ["MONTHLY", "QUARTERLY", "YEARLY"] as const;
export const BILLING_PLAN_TIMINGS = ["ADVANCE", "ARREARS"] as const;
export const BILLING_PLAN_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "RENEWED"] as const;

const date = z.iso.date().refine((value) => value >= "1000-01-01" && value <= "9998-12-31");
const timestamp = z.iso.datetime({ offset: true });
const id = masterIdSchema;
const text = (max: number) => z.string().trim().min(1).max(max);
const positiveDecimal = z.string().regex(/^\d{1,14}(?:\.\d{1,6})?$/).refine((value) => Number(value) > 0);
const page = z.number().int().min(1).max(1_000_000);
const limit = z.number().int().min(1).max(100);
const range = (from: string | undefined, to: string | undefined) => !from || !to || from <= to;

export const billingPlanInputSchema = z.strictObject({
  active: z.boolean(),
  customerId: id,
  name: text(200),
  contractRef: text(200).nullable(),
  startDate: date,
  endDate: date.nullable(),
  frequency: z.enum(BILLING_PLAN_FREQUENCIES),
  billingTiming: z.enum(BILLING_PLAN_TIMINGS),
  currency: z.string().regex(/^[A-Z]{3}$/),
  dueDays: z.number().int().min(0).max(365),
  taxTreatment: z.enum(INVOICE_TAX_TREATMENTS),
  placeOfSupply: text(100).nullable(),
  bankAccountId: id.nullable(),
  previousInvoiceReference: text(200).nullable(),
  lines: z.array(invoiceDraftLineInputSchema).min(1).max(40),
}).superRefine((value, ctx) => {
  if (value.endDate && value.endDate < value.startDate) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must not precede start date." });
  }
  if (value.taxTreatment !== "NON_GST" && value.lines.some((line) => !line.taxRateId)) {
    ctx.addIssue({ code: "custom", path: ["lines"], message: "GST plans require a tax rate on every line." });
  }
  if (value.taxTreatment === "DOMESTIC" && !value.placeOfSupply) {
    ctx.addIssue({ code: "custom", path: ["placeOfSupply"], message: "Domestic GST requires place of supply." });
  }
});

export const billingPlanSummarySchema = z.strictObject({
  id,
  version: z.number().int().min(1),
  customerId: id,
  customerName: z.string().nullable(),
  name: z.string(),
  contractRef: z.string().nullable(),
  startDate: date,
  endDate: date.nullable(),
  anchorDate: date,
  frequency: z.enum(BILLING_PLAN_FREQUENCIES),
  billingTiming: z.enum(BILLING_PLAN_TIMINGS),
  nextPeriodStart: date.nullable(),
  nextBillDate: date.nullable(),
  nextPeriodEnd: date.nullable(),
  nextPeriodPartial: z.boolean(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  dueDays: z.number().int().min(0),
  taxTreatment: z.enum(INVOICE_TAX_TREATMENTS),
  placeOfSupply: z.string().nullable(),
  bankAccountId: id.nullable(),
  status: z.enum(BILLING_PLAN_STATUSES),
  active: z.boolean(),
  predecessorPlanId: id.nullable(),
  previousInvoiceReference: z.string().nullable(),
  nextCycleFailed: z.boolean(),
  createdAt: timestamp.nullable(),
  updatedAt: timestamp.nullable(),
});

export const billingPlanDetailSchema = billingPlanSummarySchema.extend({
  successorPlanId: id.nullable(),
  lines: z.array(invoiceDraftLineInputSchema),
});

export const billingPlanListQuerySchema = z.strictObject({
  page: page.optional(),
  limit: limit.optional(),
  search: z.string().trim().max(200).optional(),
  customerId: id.optional(),
  status: z.enum([...BILLING_PLAN_STATUSES, "all"] as const).optional(),
  dueFrom: date.optional(),
  dueTo: date.optional(),
}).refine((value) => range(value.dueFrom, value.dueTo), { path: ["dueTo"], message: "Invalid date range." });

export const billingPlanCycleQuerySchema = z.strictObject({
  page: page.optional(),
  limit: limit.optional(),
  periodFrom: date.optional(),
  periodTo: date.optional(),
  invoiceStatus: z.enum(INVOICE_STATUSES).optional(),
}).refine((value) => range(value.periodFrom, value.periodTo), { path: ["periodTo"], message: "Invalid date range." });

export const billingPlanEventQuerySchema = z.strictObject({
  page: page.optional(),
  limit: limit.optional(),
});

export const billingPlanProjectionQuerySchema = z.strictObject({
  through: date.optional(),
  cursor: date.optional(),
  limit: limit.optional(),
});

export const billingPlanPeriodSchema = z.strictObject({
  periodStart: date,
  periodEnd: date,
  scheduledDate: date,
  nextPeriodStart: date.nullable(),
  partial: z.boolean(),
  due: z.boolean(),
  canGenerate: z.boolean(),
  requiresReview: z.boolean(),
});

export const billingPlanProjectionSchema = z.strictObject({
  periods: z.array(billingPlanPeriodSchema),
  nextCursor: date.nullable(),
});

export const billingPlanCycleSchema = z.strictObject({
  id,
  billingPlanId: id,
  periodStart: date,
  periodEnd: date,
  scheduledDate: date,
  invoiceId: id.nullable(),
  invoiceNo: z.string().nullable(),
  invoiceStatus: z.enum(INVOICE_STATUSES).nullable(),
  status: z.enum(["GENERATED", "FAILED"]),
  generatedAt: timestamp.nullable(),
  lastError: z.string().nullable(),
});

export const billingPlanEventSchema = z.strictObject({
  id,
  action: z.string().min(1),
  effectiveDate: date,
  reason: z.string(),
  actorUserId: id.nullable(),
  relatedPlanId: id.nullable(),
  createdAt: timestamp.nullable(),
});

export const billingPlanGenerateInputSchema = z.strictObject({
  periodStart: date,
  fxRate: positiveDecimal.nullable(),
  fxRateDate: date.nullable(),
  confirmPartialFullRate: z.boolean(),
});

export const billingPlanLifecycleInputSchema = z.strictObject({
  effectiveDate: date,
  reason: text(500),
});

export const billingPlanRenewInputSchema = billingPlanLifecycleInputSchema.extend({
  plan: billingPlanInputSchema,
});

export const billingPlanPagedSummariesSchema = z.array(billingPlanSummarySchema);
export const billingPlanPagedCyclesSchema = z.array(billingPlanCycleSchema);
export const billingPlanPagedEventsSchema = z.array(billingPlanEventSchema);
export { apiPaginationSchema };

export type BillingPlanInput = z.infer<typeof billingPlanInputSchema>;
export type BillingPlanSummary = z.infer<typeof billingPlanSummarySchema>;
export type BillingPlanDetail = z.infer<typeof billingPlanDetailSchema>;
export type BillingPlanListQuery = z.infer<typeof billingPlanListQuerySchema>;
export type BillingPlanCycleQuery = z.infer<typeof billingPlanCycleQuerySchema>;
export type BillingPlanEventQuery = z.infer<typeof billingPlanEventQuerySchema>;
export type BillingPlanProjectionQuery = z.infer<typeof billingPlanProjectionQuerySchema>;
export type BillingPlanGenerateInput = z.infer<typeof billingPlanGenerateInputSchema>;
export type BillingPlanLifecycleInput = z.infer<typeof billingPlanLifecycleInputSchema>;
export type BillingPlanRenewInput = z.infer<typeof billingPlanRenewInputSchema>;
export type BillingPlanCycle = z.infer<typeof billingPlanCycleSchema>;
export type BillingPlanEvent = z.infer<typeof billingPlanEventSchema>;
export type BillingPlanProjection = z.infer<typeof billingPlanProjectionSchema>;
