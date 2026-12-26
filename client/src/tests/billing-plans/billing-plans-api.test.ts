import { afterEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken, setCsrfToken } from "../../api/csrf";
import {
  createBillingPlan,
  generateBillingPlanDraft,
  getBillingPlan,
  getBillingPlanSchedule,
  listBillingPlanCycles,
  listBillingPlanEvents,
  listBillingPlans,
  listUpcomingBillingPlans,
  pauseBillingPlan,
  renewBillingPlan,
  resumeBillingPlan,
  updateBillingPlan,
} from "../../api/billingPlans";
import type { BillingPlanInput } from "../../api/billingPlans.schemas";

const csrf = "billing-plan-csrf-test";
const pagination = { page: 1, limit: 10, totalRecords: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
const line = { serviceId: null, description: "Monthly support", sacCode: null, unit: "Month", quantity: "1", unitRate: "10000", discountAmount: "0", taxRateId: null };
const input: BillingPlanInput = {
  active: true, customerId: "1", name: "Annual support", contractRef: null,
  startDate: "2026-12-01", endDate: "2027-11-30", frequency: "MONTHLY", billingTiming: "ADVANCE",
  currency: "INR", dueDays: 30, taxTreatment: "NON_GST", placeOfSupply: null,
  bankAccountId: null, previousInvoiceReference: null, lines: [line],
};
const summary = {
  id: "1", version: 3, customerId: "1", customerName: "Acme", name: "Annual support",
  contractRef: null, startDate: "2026-12-01", endDate: "2027-11-30", anchorDate: "2026-12-01",
  frequency: "MONTHLY", billingTiming: "ADVANCE", nextPeriodStart: "2026-12-01",
  nextBillDate: "2026-12-01", nextPeriodEnd: "2026-12-31", nextPeriodPartial: false,
  currency: "INR", dueDays: 30, taxTreatment: "NON_GST", placeOfSupply: null,
  bankAccountId: null, status: "ACTIVE", active: true, predecessorPlanId: null,
  previousInvoiceReference: null, nextCycleFailed: false,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
};
const detail = { ...summary, successorPlanId: null, lines: [line] };
const cycle = {
  id: "7", billingPlanId: "1", periodStart: "2026-12-01", periodEnd: "2026-12-31",
  scheduledDate: "2026-12-01", invoiceId: "9", invoiceNo: null, invoiceStatus: "DRAFT",
  status: "GENERATED", generatedAt: "2026-12-24T03:00:00.000Z", lastError: null,
};
const event = { id: "4", action: "PAUSE", effectiveDate: "2026-12-24", reason: "Customer request", actorUserId: "2", relatedPlanId: null, createdAt: "2026-12-24T03:00:00.000Z" };
const projection = {
  periods: [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", nextPeriodStart: "2027-01-01", partial: false, due: true, canGenerate: true, requiresReview: false }],
  nextCursor: "2027-01-01",
};
function respond(data: unknown, status = 200, paged = false, etag?: string) {
  return new Response(JSON.stringify({ success: true, message: "OK", data, requestId: "billing-test-1", ...(paged ? { meta: { pagination } } : {}) }), {
    status, headers: { "Content-Type": "application/json", ...(etag ? { ETag: etag } : {}) },
  });
}
function mock(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
function request(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, options, headers: new Headers(options.headers) };
}
afterEach(() => { clearCsrfToken(); vi.unstubAllGlobals(); });

describe("Billing plan API", () => {
  it("lists plans with filters and pagination", async () => {
    const f = mock(respond([summary], 200, true));
    const result = await listBillingPlans({ page: 1, limit: 10, search: "Acme", status: "ACTIVE" });
    expect(result.data[0].id).toBe("1");
    expect(result.pagination.totalRecords).toBe(1);
    expect(request(f).url).toBe("/api/v1/billing-plans?page=1&limit=10&search=Acme&status=ACTIVE");
  });

  it("uses the upcoming endpoint with the same paginated envelope", async () => {
    const f = mock(respond([summary], 200, true));
    const result = await listUpcomingBillingPlans({ dueTo: "2026-12-31" });
    expect(result.data).toHaveLength(1);
    expect(request(f).url).toBe("/api/v1/billing-plans/upcoming?dueTo=2026-12-31");
  });

  it("reads detail and returns the server ETag", async () => {
    mock(respond(detail, 200, false, '"3"'));
    const result = await getBillingPlan("1");
    expect(result.data.lines).toHaveLength(1);
    expect(result.etag).toBe('"3"');
  });

  it("rejects unsafe identifiers before fetching", () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(() => getBillingPlan("../bad")).toThrow(/Invalid billing plan identifier/);
    expect(f).not.toHaveBeenCalled();
  });

  it("creates a plan with CSRF and the correct body", async () => {
    setCsrfToken(csrf);
    const f = mock(respond(detail, 201, false, '"3"'));
    const result = await createBillingPlan(input);
    const r = request(f);
    expect(result.status).toBe(201);
    expect(r.url).toBe("/api/v1/billing-plans");
    expect(r.options.method).toBe("POST");
    expect(r.headers.get("X-CSRF-Token")).toBe(csrf);
    expect(JSON.parse(String(r.options.body))).toMatchObject({ name: input.name, lines: [line] });
  });

  it("updates with an exact quoted If-Match", async () => {
    setCsrfToken(csrf);
    const f = mock(respond(detail, 200, false, '"3"'));
    await updateBillingPlan("1", input, '"3"');
    const r = request(f);
    expect(r.options.method).toBe("PUT");
    expect(r.headers.get("If-Match")).toBe('"3"');
  });

  it("rejects malformed ETags without making a request", () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(() => updateBillingPlan("1", input, "3")).toThrow(/valid version ETag/);
    expect(f).not.toHaveBeenCalled();
  });

  it("reads a schedule projection without creating cycles", async () => {
    const f = mock(respond(projection));
    const result = await getBillingPlanSchedule("1", { through: "2027-03-31", limit: 10 });
    expect(result.data.periods[0].canGenerate).toBe(true);
    expect(result.data.nextCursor).toBe("2027-01-01");
    expect(request(f).url).toBe("/api/v1/billing-plans/1/schedule?through=2027-03-31&limit=10");
    expect(request(f).options.method ?? "GET").toBe("GET");
  });

  it("lists cycles with nullable failure fields", async () => {
    const failed = { ...cycle, invoiceId: null, invoiceNo: null, invoiceStatus: null, status: "FAILED", generatedAt: null, lastError: "Preparation failed" };
    mock(respond([failed], 200, true));
    const result = await listBillingPlanCycles("1", { page: 1 });
    expect(result.data[0].generatedAt).toBeNull();
    expect(result.data[0].lastError).toBe("Preparation failed");
  });

  it("lists events with pagination", async () => {
    mock(respond([event], 200, true));
    const result = await listBillingPlanEvents("1", { page: 1 });
    expect(result.data[0].action).toBe("PAUSE");
    expect(result.pagination.totalRecords).toBe(1);
  });

  it("generates a draft with CSRF and If-Match", async () => {
    setCsrfToken(csrf);
    const f = mock(respond(cycle, 201));
    const result = await generateBillingPlanDraft("1", { periodStart: "2026-12-01", fxRate: null, fxRateDate: null, confirmPartialFullRate: false }, '"3"');
    const r = request(f);
    expect(result.data.invoiceId).toBe("9");
    expect(r.url).toBe("/api/v1/billing-plans/1/generate");
    expect(r.headers.get("If-Match")).toBe('"3"');
    expect(r.headers.get("X-CSRF-Token")).toBe(csrf);
  });

  it.each([
    ["pause", pauseBillingPlan, "PAUSED"],
    ["resume", resumeBillingPlan, "ACTIVE"],
  ] as const)("%s posts a lifecycle request", async (action, fn, status) => {
    setCsrfToken(csrf);
    const f = mock(respond({ ...detail, status, active: status === "ACTIVE" }));
    await fn("1", { effectiveDate: "2026-12-24", reason: "Customer request" }, '"3"');
    const r = request(f);
    expect(r.url).toBe(`/api/v1/billing-plans/1/${action}`);
    expect(r.headers.get("If-Match")).toBe('"3"');
    expect(r.options.method).toBe("POST");
  });

  it("renews a plan using the nested replacement plan", async () => {
    setCsrfToken(csrf);
    const f = mock(respond({ ...detail, id: "2", predecessorPlanId: "1" }, 201));
    const result = await renewBillingPlan("1", { effectiveDate: "2026-12-24", reason: "Renewed contract", plan: input }, '"3"');
    expect(result.data.id).toBe("2");
    const r = request(f);
    expect(r.url).toBe("/api/v1/billing-plans/1/renew");
    expect(JSON.parse(String(r.options.body)).plan.lines).toHaveLength(1);
  });

  it("rejects missing pagination instead of silently returning incomplete results", async () => {
    mock(respond([summary]));
    await expect(listBillingPlans()).rejects.toThrow(/pagination/);
  });

  it("rejects malformed server response fields", async () => {
    mock(respond({ ...detail, version: "three" }));
    await expect(getBillingPlan("1")).rejects.toThrow();
  });

  it("does not retry a failed mutation", async () => {
    setCsrfToken(csrf);
    const f = mock(new Response(JSON.stringify({ success: false, message: "Conflict", data: null, error: { code: "VERSION_CONFLICT", details: [] }, requestId: "billing-test-1" }), { status: 412, headers: { "Content-Type": "application/json" } }));
    await expect(updateBillingPlan("1", input, '"3"')).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
  });
});