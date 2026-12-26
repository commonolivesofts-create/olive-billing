import { describe, expect, it } from "vitest";
import { billingPlanDetailSchema } from "../../api/billingPlans.schemas";
import type { z } from "zod";
import { billingPlanToFormValues, validateBillingPlanForm } from "../../pages/billing-plans/billingPlanFormHelpers";

describe("Billing Plan edit form conversion", () => {
  const detail = {
    id: "7", version: 3, customerId: "2", name: "Annual support", contractRef: null,
    startDate: "2026-12-01", endDate: "2027-11-30", frequency: "MONTHLY", billingTiming: "ADVANCE",
    currency: "INR", dueDays: 30, taxTreatment: "NON_GST", placeOfSupply: null,
    bankAccountId: null, previousInvoiceReference: null,
    lines: [{ serviceId: null, description: "Support", sacCode: null, unit: "Month", quantity: "1", unitRate: "1000", discountAmount: "0", taxRateId: null }],
  } as z.infer<typeof billingPlanDetailSchema>;
  it("populates editable fields and lines", () => {
    const values = billingPlanToFormValues(detail);
    expect(values.name).toBe("Annual support");
    expect(values.contractRef).toBe("");
    expect(values.dueDays).toBe("30");
    expect(values.lines[0].description).toBe("Support");
  });
  it("validates an unchanged plan as an update payload", () => {
    const result = validateBillingPlanForm(billingPlanToFormValues(detail));
    expect(result.input?.active).toBe(true);
    expect(result.input?.customerId).toBe("2");
  });
});
