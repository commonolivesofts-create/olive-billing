import { describe, expect, it } from "vitest";
import { billingPlanProjectionSchema } from "../../api/billingPlans.schemas";

describe("billing schedule projection contract", () => {
  it("accepts projected periods with due, partial and review flags", () => {
    const parsed = billingPlanProjectionSchema.parse({
      periods: [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", nextPeriodStart: "2027-01-01", partial: false, due: true, canGenerate: true, requiresReview: false }],
      nextCursor: "2027-01-01",
    });
    expect(parsed.periods[0].canGenerate).toBe(true);
    expect(parsed.nextCursor).toBe("2027-01-01");
  });
  it("supports an empty final page", () => {
    expect(billingPlanProjectionSchema.parse({ periods: [], nextCursor: null })).toEqual({ periods: [], nextCursor: null });
  });
  it("rejects missing generation eligibility", () => {
    expect(billingPlanProjectionSchema.safeParse({ periods: [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", nextPeriodStart: null, partial: false, due: true, requiresReview: false }], nextCursor: null }).success).toBe(false);
  });
});