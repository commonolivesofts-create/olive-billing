import type { BillingPlanDetail } from "../../api/billingPlans.schemas";

export const show = (value: string | number | null | undefined): string =>
  value === null || value === undefined || value === "" ? "-" : String(value);

export function billingPlanDetailFields(plan: BillingPlanDetail) {
  return [
    ["Customer", plan.customerName ?? `Customer #${plan.customerId}`],
    ["Status", plan.status],
    ["Active", plan.active ? "Yes" : "No"],
    ["Contract reference", show(plan.contractRef)],
    ["Start date", plan.startDate],
    ["End date", show(plan.endDate)],
    ["Frequency", plan.frequency],
    ["Billing timing", plan.billingTiming],
    ["Currency", plan.currency],
    ["Payment due (days)", plan.dueDays],
    ["Tax treatment", plan.taxTreatment],
    ["Place of supply", show(plan.placeOfSupply)],
    ["Next bill date", show(plan.nextBillDate)],
    ["Next period start", show(plan.nextPeriodStart)],
    ["Next period end", show(plan.nextPeriodEnd)],
    ["Partial next period", plan.nextPeriodPartial ? "Yes" : "No"],
    ["Cycle needs review", plan.nextCycleFailed ? "Yes" : "No"],
    ["Previous invoice reference", show(plan.previousInvoiceReference)],
    ["Predecessor plan ID", show(plan.predecessorPlanId)],
    ["Successor plan ID", show(plan.successorPlanId)],
    ["Version", plan.version],
  ] as const;
}
