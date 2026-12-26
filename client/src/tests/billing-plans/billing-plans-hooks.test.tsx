import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { advanceSessionGeneration } from "../../api/sessionEvents";
import {
  billingPlanQueryKeys,
  useBillingPlanCyclesQuery,
  useBillingPlanDetailQuery,
  useBillingPlanEventsQuery,
  useBillingPlanListQuery,
  useBillingPlanScheduleQuery,
  useCreateBillingPlanMutation,
  useGenerateBillingPlanDraftMutation,
  usePauseBillingPlanMutation,
  useRenewBillingPlanMutation,
  useResumeBillingPlanMutation,
  useUpcomingBillingPlansQuery,
  useUpdateBillingPlanMutation,
} from "../../hooks/useBillingPlans";
import { invoiceQueryKeys } from "../../hooks/useInvoices";

const api = vi.hoisted(() => ({
  listBillingPlans: vi.fn(),
  listUpcomingBillingPlans: vi.fn(),
  getBillingPlan: vi.fn(),
  getBillingPlanSchedule: vi.fn(),
  listBillingPlanCycles: vi.fn(),
  listBillingPlanEvents: vi.fn(),
  createBillingPlan: vi.fn(),
  updateBillingPlan: vi.fn(),
  generateBillingPlanDraft: vi.fn(),
  pauseBillingPlan: vi.fn(),
  resumeBillingPlan: vi.fn(),
  renewBillingPlan: vi.fn(),
}));

vi.mock("../../api/billingPlans", () => api);

function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const planInput = {
  active: true,
  customerId: "1",
  name: "Annual support",
  contractRef: null,
  startDate: "2026-12-01",
  endDate: "2027-11-30",
  frequency: "MONTHLY" as const,
  billingTiming: "ADVANCE" as const,
  currency: "INR",
  dueDays: 30,
  taxTreatment: "NON_GST" as const,
  placeOfSupply: null,
  bankAccountId: null,
  previousInvoiceReference: null,
  lines: [{
    serviceId: null,
    description: "Support",
    sacCode: null,
    unit: "Month",
    quantity: "1",
    unitRate: "10000",
    discountAmount: "0",
    taxRateId: null,
  }],
};
const lifecycleInput = { effectiveDate: "2026-12-24", reason: "Customer requested hold" };
const generateInput = {
  periodStart: "2026-12-01",
  fxRate: null,
  fxRateDate: null,
  confirmPartialFullRate: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.clearAllMocks();
});

describe("Billing plan React Query hooks", () => {
  it("loads the plan list with supplied filters", async () => {
    const { wrapper } = setup();
    api.listBillingPlans.mockResolvedValue({ data: [], pagination: { totalRecords: 0 } });
    const params = { page: 2, search: "support" };
    const { result } = renderHook(() => useBillingPlanListQuery(params), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listBillingPlans).toHaveBeenCalledWith(params, expect.any(AbortSignal));
  });

  it("loads upcoming plans independently from the main list", async () => {
    const { wrapper } = setup();
    api.listUpcomingBillingPlans.mockResolvedValue({ data: [], pagination: { totalRecords: 0 } });
    const { result } = renderHook(() => useUpcomingBillingPlansQuery({ dueTo: "2026-12-31" }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.listUpcomingBillingPlans).toHaveBeenCalledTimes(1);
    expect(api.listBillingPlans).not.toHaveBeenCalled();
  });

  it("does not fetch detail when the identifier is missing or disabled", async () => {
    const { wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ id, enabled }: { id: string | null; enabled: boolean }) => useBillingPlanDetailQuery(id, enabled),
      { wrapper, initialProps: { id: null as string | null, enabled: true } },
    );
    expect(result.current.fetchStatus).toBe("idle");
    rerender({ id: "1", enabled: false });
    expect(result.current.fetchStatus).toBe("idle");
    expect(api.getBillingPlan).not.toHaveBeenCalled();
  });

  it("loads a plan detail when enabled", async () => {
    const { wrapper } = setup();
    api.getBillingPlan.mockResolvedValue({ data: { id: "1", version: 3 }, etag: '"3"' });
    const { result } = renderHook(() => useBillingPlanDetailQuery("1"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.etag).toBe('"3"');
    expect(api.getBillingPlan).toHaveBeenCalledWith("1", expect.any(AbortSignal));
  });

  it("loads schedule, cycles and events with their own parameters", async () => {
    const { wrapper } = setup();
    api.getBillingPlanSchedule.mockResolvedValue({ data: { periods: [], nextCursor: null } });
    api.listBillingPlanCycles.mockResolvedValue({ data: [], pagination: { totalRecords: 0 } });
    api.listBillingPlanEvents.mockResolvedValue({ data: [], pagination: { totalRecords: 0 } });
    const schedule = renderHook(() => useBillingPlanScheduleQuery("1", { limit: 5 }), { wrapper });
    const cycles = renderHook(() => useBillingPlanCyclesQuery("1", { page: 2 }), { wrapper });
    const events = renderHook(() => useBillingPlanEventsQuery("1", { page: 3 }), { wrapper });
    await waitFor(() => {
      expect(schedule.result.current.isSuccess).toBe(true);
      expect(cycles.result.current.isSuccess).toBe(true);
      expect(events.result.current.isSuccess).toBe(true);
    });
    expect(api.getBillingPlanSchedule).toHaveBeenCalledWith("1", { limit: 5 }, expect.any(AbortSignal));
    expect(api.listBillingPlanCycles).toHaveBeenCalledWith("1", { page: 2 }, expect.any(AbortSignal));
    expect(api.listBillingPlanEvents).toHaveBeenCalledWith("1", { page: 3 }, expect.any(AbortSignal));
  });

  it("invalidates both billing-plan and invoice caches after creation", async () => {
    const { client, wrapper } = setup();
    api.createBillingPlan.mockResolvedValue({ data: { id: "1", version: 1 } });
    client.setQueryData(billingPlanQueryKeys.list({}), { data: [] });
    client.setQueryData(invoiceQueryKeys.list({}), { data: [] });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateBillingPlanMutation(), { wrapper });
    await act(async () => { await result.current.mutateAsync(planInput); });
    expect(api.createBillingPlan).toHaveBeenCalledWith(planInput);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: billingPlanQueryKeys.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: invoiceQueryKeys.all });
  });

  it("updates with an exact ETag and invalidates dependent caches", async () => {
    const { client, wrapper } = setup();
    api.updateBillingPlan.mockResolvedValue({ data: { id: "1", version: 4 } });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateBillingPlanMutation(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ id: "1", input: planInput, ifMatch: '"3"' }); });
    expect(api.updateBillingPlan).toHaveBeenCalledWith("1", planInput, '"3"');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: billingPlanQueryKeys.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: invoiceQueryKeys.all });
  });

  it("generates a draft once with the supplied version", async () => {
    const { wrapper } = setup();
    api.generateBillingPlanDraft.mockResolvedValue({ data: { id: "8", status: "GENERATED" } });
    const { result } = renderHook(() => useGenerateBillingPlanDraftMutation(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ id: "1", input: generateInput, ifMatch: '"2"' }); });
    expect(api.generateBillingPlanDraft).toHaveBeenCalledTimes(1);
    expect(api.generateBillingPlanDraft).toHaveBeenCalledWith("1", generateInput, '"2"');
  });

  it("passes through pause and resume lifecycle actions", async () => {
    const { wrapper } = setup();
    api.pauseBillingPlan.mockResolvedValue({ data: { id: "1", status: "PAUSED" } });
    api.resumeBillingPlan.mockResolvedValue({ data: { id: "1", status: "ACTIVE" } });
    const pause = renderHook(() => usePauseBillingPlanMutation(), { wrapper });
    const resume = renderHook(() => useResumeBillingPlanMutation(), { wrapper });
    await act(async () => { await pause.result.current.mutateAsync({ id: "1", input: lifecycleInput, ifMatch: '"3"' }); });
    await act(async () => { await resume.result.current.mutateAsync({ id: "1", input: lifecycleInput, ifMatch: '"4"' }); });
    expect(api.pauseBillingPlan).toHaveBeenCalledWith("1", lifecycleInput, '"3"');
    expect(api.resumeBillingPlan).toHaveBeenCalledWith("1", lifecycleInput, '"4"');
  });

  it("renews using a nested replacement plan", async () => {
    const { wrapper } = setup();
    api.renewBillingPlan.mockResolvedValue({ data: { id: "2", status: "ACTIVE" } });
    const { result } = renderHook(() => useRenewBillingPlanMutation(), { wrapper });
    const input = { ...lifecycleInput, plan: planInput };
    await act(async () => { await result.current.mutateAsync({ id: "1", input, ifMatch: '"5"' }); });
    expect(api.renewBillingPlan).toHaveBeenCalledWith("1", input, '"5"');
  });

  it("does not invalidate caches after the session generation changes", async () => {
    const { client, wrapper } = setup();
    let resolve!: (value: unknown) => void;
    api.createBillingPlan.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateBillingPlanMutation(), { wrapper });
    let pending!: Promise<unknown>;
    await act(async () => { pending = result.current.mutateAsync(planInput); });
    advanceSessionGeneration();
    await act(async () => { resolve({ data: { id: "1" } }); await pending; });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("does not retry a failed mutation", async () => {
    const { wrapper } = setup();
    api.generateBillingPlanDraft.mockRejectedValue(new Error("Conflict"));
    const { result } = renderHook(() => useGenerateBillingPlanDraftMutation(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "1", input: generateInput, ifMatch: '"1"' })).rejects.toThrow("Conflict");
    });
    expect(api.generateBillingPlanDraft).toHaveBeenCalledTimes(1);
  });
});
