import { describe, expect, it } from "vitest";
import { billingPlanCycleSchema, billingPlanCycleQuerySchema } from "../../api/billingPlans.schemas";

describe("billing plan cycles contract", () => {
  const cycle = {
    id: "11", billingPlanId: "2", periodStart: "2026-12-01", periodEnd: "2026-12-31",
    scheduledDate: "2026-12-01", invoiceId: "8", invoiceNo: "INV-008",
    invoiceStatus: "DRAFT", status: "GENERATED", generatedAt: "2026-12-01T10:00:00.000Z", lastError: null,
  };

  it("accepts a generated cycle with an invoice", () => {
    expect(billingPlanCycleSchema.parse(cycle).invoiceNo).toBe("INV-008");
  });

  it("accepts a failed cycle without an invoice", () => {
    const failed = billingPlanCycleSchema.parse({
      ...cycle, invoiceId: null, invoiceNo: null, invoiceStatus: null,
      status: "FAILED", generatedAt: null, lastError: "Generation failed",
    });
    expect(failed.lastError).toBe("Generation failed");
  });

  it("accepts server-side pagination query", () => {
    expect(billingPlanCycleQuerySchema.parse({ page: 2, limit: 25 })).toEqual({ page: 2, limit: 25 });
  });
});