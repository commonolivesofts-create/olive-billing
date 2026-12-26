import { describe, expect, it } from "vitest";
import { billingPlanEventQuerySchema, billingPlanEventSchema } from "../../api/billingPlans.schemas";

describe("billing plan activity history contracts", () => {
  it("accepts a valid activity event", () => {
    const event = {
      id: "1", action: "PAUSE", effectiveDate: "2026-12-24",
      reason: "Scheduled maintenance", actorUserId: "2", relatedPlanId: null,
      createdAt: "2026-12-24T10:00:00.000Z",
    };
    expect(billingPlanEventSchema.parse(event)).toEqual(event);
  });

  it("accepts nullable activity references", () => {
    const event = {
      id: "1", action: "RESUME", effectiveDate: "2026-12-24",
      reason: "", actorUserId: null, relatedPlanId: null, createdAt: null,
    };
    expect(billingPlanEventSchema.safeParse(event).success).toBe(true);
  });

  it("validates server pagination parameters", () => {
    expect(billingPlanEventQuerySchema.parse({ page: 2, limit: 10 })).toEqual({ page: 2, limit: 10 });
    expect(billingPlanEventQuerySchema.safeParse({ page: 0, limit: 10 }).success).toBe(false);
  });
});