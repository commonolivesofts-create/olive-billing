import { z } from "zod";
import { billingPlanInputSchema } from "../../api/billingPlans.schemas";
import { emptyInvoiceLine, zodIssuesToFieldErrors, type InvoiceLineFormValues } from "../invoices/invoiceFormHelpers";

export type BillingPlanInput = z.infer<typeof billingPlanInputSchema>;
export interface BillingPlanFormValues {
  customerId: string;
  name: string;
  contractRef: string;
  startDate: string;
  endDate: string;
  frequency: BillingPlanInput["frequency"];
  billingTiming: BillingPlanInput["billingTiming"];
  currency: string;
  dueDays: string;
  taxTreatment: BillingPlanInput["taxTreatment"];
  placeOfSupply: string;
  bankAccountId: string;
  previousInvoiceReference: string;
  lines: InvoiceLineFormValues[];
}
export function emptyBillingPlanForm(): BillingPlanFormValues {
  return {
    customerId: "", name: "", contractRef: "", startDate: "", endDate: "",
    frequency: "MONTHLY", billingTiming: "ADVANCE", currency: "INR",
    dueDays: "30", taxTreatment: "NON_GST", placeOfSupply: "",
    bankAccountId: "", previousInvoiceReference: "", lines: [emptyInvoiceLine()],
  };
}
const optional = (value: string): string | null => value.trim() || null;
export function validateBillingPlanForm(values: BillingPlanFormValues, active = true): {
  input: BillingPlanInput | null;
  errors: Record<string, string>;
} {
  const dueDays = /^\d+$/.test(values.dueDays.trim()) ? Number(values.dueDays.trim()) : NaN;
  const candidate = {
    active,
    customerId: values.customerId.trim(), name: values.name.trim(),
    contractRef: optional(values.contractRef), startDate: values.startDate,
    endDate: optional(values.endDate), frequency: values.frequency,
    billingTiming: values.billingTiming, currency: values.currency.trim().toUpperCase(),
    dueDays, taxTreatment: values.taxTreatment,
    placeOfSupply: optional(values.placeOfSupply),
    bankAccountId: optional(values.bankAccountId),
    previousInvoiceReference: optional(values.previousInvoiceReference),
    lines: values.lines.map(line => ({
      serviceId: optional(line.serviceId), description: line.description.trim(),
      sacCode: optional(line.sacCode), unit: line.unit.trim(),
      quantity: line.quantity.trim(), unitRate: line.unitRate.trim(),
      discountAmount: line.discountAmount.trim(), taxRateId: optional(line.taxRateId),
    })),
  };
  const parsed = billingPlanInputSchema.safeParse(candidate);
  return parsed.success
    ? { input: parsed.data, errors: {} }
    : { input: null, errors: zodIssuesToFieldErrors(parsed.error) };
}
export function billingPlanToFormValues(plan: import("zod").z.infer<typeof import("../../api/billingPlans.schemas").billingPlanDetailSchema>): BillingPlanFormValues {
  return {
    customerId: plan.customerId,
    name: plan.name,
    contractRef: plan.contractRef ?? "",
    startDate: plan.startDate,
    endDate: plan.endDate ?? "",
    frequency: plan.frequency,
    billingTiming: plan.billingTiming,
    currency: plan.currency,
    dueDays: String(plan.dueDays),
    taxTreatment: plan.taxTreatment,
    placeOfSupply: plan.placeOfSupply ?? "",
    bankAccountId: plan.bankAccountId ?? "",
    previousInvoiceReference: plan.previousInvoiceReference ?? "",
    lines: plan.lines.map(line => ({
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