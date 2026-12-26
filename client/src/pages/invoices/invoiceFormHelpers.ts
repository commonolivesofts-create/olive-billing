import type { z } from "zod";

import {
  invoiceDraftInputSchema,
  type InvoiceDetail,
  type InvoiceDraftInput,
  type InvoiceStatus,
  type InvoiceTaxTreatment,
} from "../../api/invoices.schemas";

export interface InvoiceLineFormValues {
  serviceId: string;
  description: string;
  sacCode: string;
  unit: string;
  quantity: string;
  unitRate: string;
  discountAmount: string;
  taxRateId: string;
}

export interface InvoiceFormValues {
  customerId: string;
  documentType: "ONE_TIME" | "BILLING_PERIOD";
  invoiceDate: string;
  dueDate: string;
  poReference: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  fxRate: string;
  fxRateDate: string;
  placeOfSupply: string;
  taxTreatment: InvoiceTaxTreatment;
  bankAccountId: string;
  notes: string;
  terms: string;
  lines: InvoiceLineFormValues[];
}

export function emptyInvoiceLine(): InvoiceLineFormValues {
  return {
    serviceId: "",
    description: "",
    sacCode: "",
    unit: "",
    quantity: "1",
    unitRate: "0",
    discountAmount: "0",
    taxRateId: "",
  };
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function emptyInvoiceForm(): InvoiceFormValues {
  const date = today();

  return {
    customerId: "",
    documentType: "ONE_TIME",
    invoiceDate: date,
    dueDate: date,
    poReference: "",
    periodStart: "",
    periodEnd: "",
    currency: "INR",
    fxRate: "",
    fxRateDate: "",
    placeOfSupply: "",
    taxTreatment: "DOMESTIC",
    bankAccountId: "",
    notes: "",
    terms: "",
    lines: [emptyInvoiceLine()],
  };
}

export function invoiceToFormValues(invoice: InvoiceDetail): InvoiceFormValues {
  return {
    customerId: invoice.customerId,
    documentType: invoice.documentType,
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate,
    poReference: invoice.poReference ?? "",
    periodStart: invoice.periodStart ?? "",
    periodEnd: invoice.periodEnd ?? "",
    currency: invoice.currency,
    fxRate: invoice.fxRate ?? "",
    fxRateDate: invoice.fxRateDate ?? "",
    placeOfSupply: invoice.placeOfSupply ?? "",
    taxTreatment: invoice.taxTreatment,
    bankAccountId: invoice.bankAccountId ?? "",
    notes: invoice.notes ?? "",
    terms: invoice.terms ?? "",
    lines: invoice.lines.map((line) => ({
      serviceId: line.serviceId ?? "",
      description: line.description,
      sacCode: line.sacCode ?? "",
      unit: line.unit,
      quantity: line.quantity,
      unitRate: line.unitRate,
      discountAmount: line.discountAmount,
      taxRateId: line.taxRateId ?? "",
    })),
  };
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function formValuesToDraftInput(
  values: InvoiceFormValues,
): InvoiceDraftInput {
  const isInr = values.currency === "INR";

  return {
    customerId: values.customerId.trim(),
    documentType: values.documentType,
    invoiceDate: values.invoiceDate,
    dueDate: values.dueDate,
    poReference: optionalText(values.poReference),
    periodStart: values.periodStart === "" ? null : values.periodStart,
    periodEnd: values.periodEnd === "" ? null : values.periodEnd,
    currency: values.currency.trim().toUpperCase(),
    fxRate: isInr ? null : optionalText(values.fxRate),
    fxRateDate: isInr ? null : optionalText(values.fxRateDate),
    placeOfSupply: optionalText(values.placeOfSupply),
    taxTreatment: values.taxTreatment,
    bankAccountId:
      values.bankAccountId === "" ? null : values.bankAccountId.trim(),
    notes: optionalText(values.notes),
    terms: optionalText(values.terms),
    lines: values.lines.map((line) => ({
      serviceId: line.serviceId === "" ? null : line.serviceId,
      description: line.description.trim(),
      sacCode: optionalText(line.sacCode),
      unit: line.unit.trim(),
      quantity: line.quantity.trim(),
      unitRate: line.unitRate.trim(),
      discountAmount: line.discountAmount.trim(),
      taxRateId: line.taxRateId === "" ? null : line.taxRateId,
    })),
  };
}

export function validateDraftInput(values: InvoiceFormValues): {
  input: InvoiceDraftInput | null;
  errors: Record<string, string>;
} {
  const parsed = invoiceDraftInputSchema.safeParse(
    formValuesToDraftInput(values),
  );

  if (parsed.success) {
    return { input: parsed.data, errors: {} };
  }

  return { input: null, errors: zodIssuesToFieldErrors(parsed.error) };
}

export function zodIssuesToFieldErrors(
  error: z.ZodError,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const issue of error.issues) {
    const path = issue.path.join(".");
    if (!errors[path]) {
      errors[path] = issue.message;
    }
  }

  return errors;
}

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  DRAFT: "Draft",
  PENDING_IRN: "Pending IRN",
  ISSUED: "Issued",
  CANCELLED: "Cancelled",
};

export const INVOICE_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  ONE_TIME: "One time",
  BILLING_PERIOD: "Billing period",
};

export const INVOICE_TAX_TREATMENT_LABELS: Record<string, string> = {
  NON_GST: "Non-GST",
  DOMESTIC: "Domestic",
  LUT_WITHOUT_IGST: "LUT without IGST",
  IGST_PAID: "IGST paid",
};

export const INVOICE_PAYMENT_STATUS_LABELS: Record<string, string> = {
  UNPAID: "Unpaid",
  NOT_APPLICABLE: "Not applicable",
};

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  SENT: "Sent",
  FAILED: "Failed",
  UNKNOWN: "Unknown",
};

export function quoteVersion(version: number): string {
  return `"${version}"`;
}
