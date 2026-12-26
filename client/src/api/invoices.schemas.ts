import { z } from "zod";

import { masterIdSchema } from "./masters.schemas";

const utcTimestampSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/);

const mysqlDateTimeSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z?$/);

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Invalid date")
  .refine(
    (value) => value >= "1000-01-01" && value <= "9998-12-31",
    "Date out of range",
  );

const moneySchema = z.string().regex(/^-?\d+\.\d{2}$/);

const decimalString = (integerDigits: number) =>
  z.string().regex(new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,6})?$`));

const trimmedRequired = (max: number) => z.string().trim().min(1).max(max);

const trimmedNullable = (max: number) => z.string().trim().max(max).nullable();

const optionalText = (max: number) =>
  z.string().trim().min(1).max(max).nullable();

export const INVOICE_DOCUMENT_TYPES = ["ONE_TIME", "BILLING_PERIOD"] as const;
export type InvoiceDocumentType = (typeof INVOICE_DOCUMENT_TYPES)[number];

export const INVOICE_TAX_TREATMENTS = [
  "NON_GST",
  "DOMESTIC",
  "LUT_WITHOUT_IGST",
  "IGST_PAID",
] as const;
export type InvoiceTaxTreatment = (typeof INVOICE_TAX_TREATMENTS)[number];

export const INVOICE_STATUSES = [
  "DRAFT",
  "PENDING_IRN",
  "ISSUED",
  "CANCELLED",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_PAYMENT_STATUSES = [
  "UNPAID",
  "PARTIAL",
  "PAID",
  "NOT_APPLICABLE",
] as const;
export type InvoicePaymentStatus = (typeof INVOICE_PAYMENT_STATUSES)[number];

export const EMAIL_DELIVERY_STATUSES = [
  "PENDING",
  "SENT",
  "FAILED",
  "UNKNOWN",
] as const;
export type EmailDeliveryStatus = (typeof EMAIL_DELIVERY_STATUSES)[number];

export const EMAIL_RECONCILE_STATUSES = ["SENT", "FAILED"] as const;
export type EmailReconcileStatus = (typeof EMAIL_RECONCILE_STATUSES)[number];

export const invoiceTotalsSchema = z.strictObject({
  subtotal: moneySchema,
  discountTotal: moneySchema,
  taxableTotal: moneySchema,
  cgstTotal: moneySchema,
  sgstUtgstTotal: moneySchema,
  igstTotal: moneySchema,
  roundOff: moneySchema,
  grandTotal: moneySchema,
  totalInr: moneySchema,
});

export const invoiceLinePreviewSchema = z.strictObject({
  // The backend preview response also includes the nested calculated amounts.
  amounts: z.record(z.string(), z.unknown()).optional(),
  serviceId: masterIdSchema.nullable(),
  taxRateId: masterIdSchema.nullable(),
  description: trimmedRequired(2000),
  sacCode: z
    .string()
    .regex(/^\d{4,6}$/)
    .nullable(),
  unit: trimmedRequired(50),
  quantity: decimalString(12),
  unitRate: decimalString(14),
  discountAmount: decimalString(14),
  gstRate: z.string().regex(/^\d{1,3}(?:\.\d{1,6})?$/),
  subtotal: moneySchema,
  taxableAmount: moneySchema,
  cgstAmount: moneySchema,
  sgstUtgstAmount: moneySchema,
  igstAmount: moneySchema,
  lineTotal: moneySchema,
});

export const invoiceLineSchema = z.strictObject({
  id: z.string().min(1),
  lineNo: z.number().int().min(1),
  serviceId: masterIdSchema.nullable(),
  taxRateId: masterIdSchema.nullable(),
  description: trimmedRequired(2000),
  sacCode: z
    .string()
    .regex(/^\d{4,6}$/)
    .nullable(),
  unit: trimmedRequired(50),
  quantity: decimalString(12),
  unitRate: decimalString(14),
  discountAmount: decimalString(14),
  gstRate: z.string().regex(/^\d{1,3}(?:\.\d{1,6})?$/),
  subtotal: moneySchema,
  taxableAmount: moneySchema,
  cgstAmount: moneySchema,
  sgstUtgstAmount: moneySchema,
  igstAmount: moneySchema,
  lineTotal: moneySchema,
});

export const invoiceIrnSchema = z.strictObject({
  irn: z.string().regex(/^[a-fA-F0-9]{64}$/),
  ack_no: z.string().regex(/^\d{1,40}$/),
  ack_at: mysqlDateTimeSchema,
  verified_at: mysqlDateTimeSchema,
  cancellation_reference: z.string().trim().min(1).max(100).nullable(),
});

const invoiceSettlementFields = {
  creditTotal: moneySchema,
  debitTotal: moneySchema,
  receivedTotal: moneySchema,
  tdsTotal: moneySchema,
  balance: moneySchema.nullable(),
  paymentStatus: z.enum(INVOICE_PAYMENT_STATUSES),
  overdue: z.boolean(),
};
export const invoiceDetailSchema = z.strictObject({
  id: z.string().min(1),
  billingPlanId: masterIdSchema.nullable(),
  sourceInvoiceId: masterIdSchema.nullable(),
  version: z.number().int().min(0),
  status: z.enum(INVOICE_STATUSES),
  invoiceNo: z.string().min(1).max(16).nullable(),
  financialYear: z.string().regex(/^\d{4}-\d{2}$/),
  customerId: masterIdSchema,
  customerName: z.string().min(1),
  documentType: z.enum(INVOICE_DOCUMENT_TYPES),
  invoiceDate: dateSchema,
  dueDate: dateSchema,
  poReference: optionalText(200),
  periodStart: dateSchema.nullable(),
  periodEnd: dateSchema.nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  fxRate: decimalString(14).nullable(),
  fxRateDate: dateSchema.nullable(),
  placeOfSupply: optionalText(100),
  taxTreatment: z.enum(INVOICE_TAX_TREATMENTS),
  bankAccountId: masterIdSchema.nullable(),
  notes: optionalText(2000),
  terms: optionalText(2000),
  lines: z.array(invoiceLineSchema).max(100),
  totals: invoiceTotalsSchema,
  snapshot: z.record(z.string(), z.unknown()).nullable(),
  irn: invoiceIrnSchema.nullable(),
  issuedAt: utcTimestampSchema.nullable(),
  cancelledAt: utcTimestampSchema.nullable(),
  cancellationReason: z.string().trim().min(1).max(500).nullable(),
  cancellationReference: z.string().trim().min(1).max(100).nullable(),
  ...invoiceSettlementFields,
  createdAt: utcTimestampSchema,
  updatedAt: utcTimestampSchema,
});

export const invoiceSummarySchema = z.strictObject({
  id: z.string().min(1),
  billingPlanId: masterIdSchema.nullable(),
  sourceInvoiceId: masterIdSchema.nullable(),
  version: z.number().int().min(0),
  invoiceNo: z.string().min(1).max(16).nullable(),
  invoiceDate: dateSchema,
  dueDate: dateSchema,
  financialYear: z.string().regex(/^\d{4}-\d{2}$/),
  status: z.enum(INVOICE_STATUSES),
  currency: z.string().regex(/^[A-Z]{3}$/),
  customerId: masterIdSchema,
  customerName: z.string().min(1),
  totals: invoiceTotalsSchema,
  ...invoiceSettlementFields,
});

export const invoicePreviewSchema = z.strictObject({
  financialYear: z.string().regex(/^\d{4}-\d{2}$/),
  lines: z.array(invoiceLinePreviewSchema).max(100),
  totals: invoiceTotalsSchema,
});

export const invoiceListQuerySchema = z.strictObject({
  page: z.number().int().min(1).max(1_000_000),
  limit: z.number().int().min(1).max(100),
  search: z.string().trim().max(200),
  customerId: masterIdSchema.optional(),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
  financialYear: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  paymentStatus: z.enum(INVOICE_PAYMENT_STATUSES).optional(),
});

export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;

export const invoiceDraftLineInputSchema = z.strictObject({
  serviceId: masterIdSchema.nullable(),
  description: trimmedRequired(2000),
  sacCode: z
    .string()
    .regex(/^\d{4,6}$/)
    .nullable(),
  unit: trimmedRequired(50),
  quantity: decimalString(12).refine(
    (value) => Number(value) > 0,
    "Quantity must be positive",
  ),
  unitRate: decimalString(14),
  discountAmount: decimalString(14),
  taxRateId: masterIdSchema.nullable(),
});

export const invoiceDraftInputSchema = z
  .strictObject({
    customerId: masterIdSchema,
    documentType: z.enum(INVOICE_DOCUMENT_TYPES),
    invoiceDate: dateSchema,
    dueDate: dateSchema,
    poReference: optionalText(200),
    periodStart: dateSchema.nullable(),
    periodEnd: dateSchema.nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    fxRate: decimalString(14)
      .refine((value) => Number(value) > 0, "FX rate must be positive")
      .nullable(),
    fxRateDate: dateSchema.nullable().default(null),
    placeOfSupply: optionalText(100),
    taxTreatment: z.enum(INVOICE_TAX_TREATMENTS),
    bankAccountId: masterIdSchema.nullable(),
    notes: optionalText(2000),
    terms: optionalText(2000),
    lines: z.array(invoiceDraftLineInputSchema).max(100),
  })
  .superRefine((value, ctx) => {
    if (value.currency === "INR") {
      if (value.fxRate !== null || value.fxRateDate !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["fxRate"],
          message: "INR invoices do not require FX fields.",
        });
      }
    } else if (
      !value.fxRate ||
      !value.fxRateDate ||
      value.fxRateDate > value.invoiceDate
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fxRate"],
        message:
          "Foreign currency requires a positive rate and rate date no later than the invoice date.",
      });
    }

    if (value.dueDate < value.invoiceDate) {
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Due date precedes invoice date.",
      });
    }

    const oneMissing =
      (value.periodStart === null) !== (value.periodEnd === null);
    const reversed =
      value.periodStart !== null &&
      value.periodEnd !== null &&
      value.periodStart > value.periodEnd;
    const missingBillingPeriod =
      value.documentType === "BILLING_PERIOD" && value.periodStart === null;

    if (oneMissing || reversed || missingBillingPeriod) {
      ctx.addIssue({
        code: "custom",
        path: ["periodStart"],
        message: "Valid billing period required.",
      });
    }
  });

export type InvoiceDraftInput = z.infer<typeof invoiceDraftInputSchema>;

export const emailAttemptSchema = z.strictObject({
  id: z.string().min(1),
  deliveryKey: z.string().uuid(),
  to: z.string().email().max(254),
  cc: z.array(z.string().email().max(254)).max(5),
  subject: trimmedRequired(200),
  status: z.enum(EMAIL_DELIVERY_STATUSES),
  createdAt: mysqlDateTimeSchema,
  sentAt: mysqlDateTimeSchema.nullable(),
  errorMessage: trimmedNullable(200),
  providerMessageId: trimmedNullable(254),
});

export const emailSendResultSchema = z.strictObject({
  deliveryKey: z.string().uuid(),
  status: z.enum(EMAIL_DELIVERY_STATUSES),
});

export const emailSendInputSchema = z.strictObject({
  deliveryKey: z.string().uuid(),
  to: z.string().trim().email().max(254),
  cc: z.array(z.string().trim().email().max(254)).max(5).default([]),
  subject: trimmedRequired(200).refine(
    (value) => !/[\r\n]/.test(value),
    "Subject must not contain line breaks",
  ),
  message: z.string().max(5000),
});

export type EmailSendInput = z.infer<typeof emailSendInputSchema>;

export const emailReconcileInputSchema = z.strictObject({
  status: z.enum(EMAIL_RECONCILE_STATUSES),
  reason: z.string().trim().min(10).max(200),
});

export type EmailReconcileInput = z.infer<typeof emailReconcileInputSchema>;

export const invoiceIssueInputSchema = z.strictObject({});

export const invoiceIrnInputSchema = z.strictObject({
  irn: z.string().regex(/^[a-fA-F0-9]{64}$/),
  ackNo: z.string().regex(/^\d{1,40}$/),
  ackAt: z.string().datetime(),
  signedQr: trimmedRequired(10000),
  signedResponse: trimmedRequired(30000),
  verifiedAgainstApprovedIrp: z.literal(true),
});

export type InvoiceIrnInput = z.infer<typeof invoiceIrnInputSchema>;

export const invoiceCancelInputSchema = z.strictObject({
  reason: trimmedRequired(500),
  cancellationReference: optionalText(100),
});

export type InvoiceCancelInput = z.infer<typeof invoiceCancelInputSchema>;

export const invoicePdfResultSchema = z.strictObject({
  id: z.string().min(1),
  sha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
  url: z
    .string()
    .min(1)
    .refine(
      (value) => value.startsWith("/api/v1/invoices/"),
      "Invalid PDF URL",
    ),
});

export type InvoicePdfResult = z.infer<typeof invoicePdfResultSchema>;

export type InvoiceDetail = z.infer<typeof invoiceDetailSchema>;
export type InvoiceSummary = z.infer<typeof invoiceSummarySchema>;
export type InvoicePreview = z.infer<typeof invoicePreviewSchema>;
export type InvoiceLine = z.infer<typeof invoiceLineSchema>;
export type InvoiceIrn = z.infer<typeof invoiceIrnSchema>;
export type EmailAttempt = z.infer<typeof emailAttemptSchema>;

export type InvoiceListParams = {
  page?: number;
  limit?: number;
  search?: string;
  customerId?: string;
  dateFrom?: string;
  dateTo?: string;
  financialYear?: string;
  status?: InvoiceStatus;
  paymentStatus?: InvoicePaymentStatus;
};

export type InvoiceListResult = {
  data: InvoiceSummary[];
  pagination: {
    page: number;
    limit: number;
    totalRecords: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};
