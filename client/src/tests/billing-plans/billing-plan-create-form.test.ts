import { describe, expect, it } from "vitest";
import { emptyBillingPlanForm, validateBillingPlanForm } from "../../pages/billing-plans/billingPlanFormHelpers";

describe("Billing Plan create form validation", () => {
  function valid() {
    const values = emptyBillingPlanForm();
    values.customerId = "1";
    values.name = "Annual support";
    values.startDate = "2026-12-01";
    values.lines[0].description = "Monthly support";
    values.lines[0].unit = "Month";
    values.lines[0].unitRate = "10000";
    return values;
  }
  it("builds a valid backend payload with null optional values", () => {
    const result = validateBillingPlanForm(valid());
    expect(result.errors).toEqual({});
    expect(result.input).toMatchObject({ active: true, customerId: "1", frequency: "MONTHLY", dueDays: 30, contractRef: null, endDate: null });
    expect(result.input?.lines[0]).toMatchObject({ description: "Monthly support", serviceId: null, taxRateId: null });
  });
  it("requires a customer, plan name and start date", () => {
    const result = validateBillingPlanForm(emptyBillingPlanForm());
    expect(result.input).toBeNull();
    expect(result.errors.customerId).toBeTruthy();
    expect(result.errors.name).toBeTruthy();
    expect(result.errors.startDate).toBeTruthy();
  });
  it("rejects end date before start date", () => {
    const values = valid(); values.endDate = "2026-11-30";
    expect(validateBillingPlanForm(values).errors.endDate).toBeTruthy();
  });
  it("requires place of supply for domestic GST", () => {
    const values = valid(); values.taxTreatment = "DOMESTIC";
    expect(validateBillingPlanForm(values).errors.placeOfSupply).toBeTruthy();
  });
  it("requires tax rate on every GST line", () => {
    const values = valid(); values.taxTreatment = "IGST_PAID";
    expect(validateBillingPlanForm(values).errors.lines).toBeTruthy();
  });
  it("rejects fractional and out-of-range due days", () => {
    const values = valid(); values.dueDays = "1.5";
    expect(validateBillingPlanForm(values).errors.dueDays).toBeTruthy();
    values.dueDays = "366";
    expect(validateBillingPlanForm(values).errors.dueDays).toBeTruthy();
  });
  it("rejects more than forty lines", () => {
    const values = valid(); values.lines = Array.from({ length: 41 }, () => ({ ...values.lines[0] }));
    expect(validateBillingPlanForm(values).errors.lines).toBeTruthy();
  });
});