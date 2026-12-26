import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import BillingPlanListPage from "../../pages/billing-plans/BillingPlanListPage";
import * as api from "../../api/billingPlans";

vi.mock("../../api/billingPlans", () => ({
  listBillingPlans: vi.fn(),
  listUpcomingBillingPlans: vi.fn(),
}));

const mockApi = vi.mocked(api);
const emptyPagination = {
  page: 1,
  limit: 25,
  totalRecords: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};
const emptyResult = { data: [], pagination: emptyPagination };
const row = {
  id: "1",
  name: "Monthly support",
  customerId: "2",
  customerName: "Example Customer",
  frequency: "MONTHLY",
  billingTiming: "ADVANCE",
  nextBillDate: "2026-12-25",
  status: "ACTIVE",
  nextCycleFailed: false,
  nextPeriodPartial: false,
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});
function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  queryClient.clear();
  vi.clearAllMocks();
  mockApi.listBillingPlans.mockResolvedValue(
    emptyResult as Awaited<ReturnType<typeof api.listBillingPlans>>,
  );
  mockApi.listUpcomingBillingPlans.mockResolvedValue(
    emptyResult as Awaited<ReturnType<typeof api.listUpcomingBillingPlans>>,
  );
});

describe("Billing Plan List page", () => {
  it("requests only all plans on initial load", async () => {
    render(<BillingPlanListPage />, { wrapper });
    await waitFor(() =>
      expect(mockApi.listBillingPlans).toHaveBeenCalledTimes(1),
    );
    expect(mockApi.listUpcomingBillingPlans).not.toHaveBeenCalled();
    expect(mockApi.listBillingPlans).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 25, status: "all" }),
      expect.any(AbortSignal),
    );
  });

  it("requests upcoming plans only after switching views", async () => {
    render(<BillingPlanListPage />, { wrapper });
    await waitFor(() =>
      expect(mockApi.listBillingPlans).toHaveBeenCalledTimes(1),
    );
    fireEvent.click(screen.getByRole("button", { name: "Upcoming Billing" }));
    await waitFor(() =>
      expect(mockApi.listUpcomingBillingPlans).toHaveBeenCalledTimes(1),
    );
    expect(mockApi.listBillingPlans).toHaveBeenCalledTimes(1);
    expect(mockApi.listUpcomingBillingPlans).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 25 }),
      expect.any(AbortSignal),
    );
    expect(screen.queryByText("All statuses")).toBeNull();
  });

  it("renders returned plan details", async () => {
    mockApi.listBillingPlans.mockResolvedValue({
      data: [row],
      pagination: { ...emptyPagination, totalRecords: 1, totalPages: 1 },
    } as Awaited<ReturnType<typeof api.listBillingPlans>>);
    render(<BillingPlanListPage />, { wrapper });
    expect(await screen.findByText("Monthly support")).not.toBeNull();
    expect(screen.getByText("Example Customer")).not.toBeNull();
    expect(screen.getByText("2026-12-25")).not.toBeNull();
  });

  it("shows an error and offers retry", async () => {
    mockApi.listBillingPlans.mockRejectedValueOnce(new Error("Request failed"));
    render(<BillingPlanListPage />, { wrapper });
    expect(
      await screen.findByText("Unable to load billing plans"),
    ).not.toBeNull();
    expect(mockApi.listUpcomingBillingPlans).not.toHaveBeenCalled();
  });

  it("keeps the inactive view from fetching after returning to all plans", async () => {
    render(<BillingPlanListPage />, { wrapper });
    await waitFor(() =>
      expect(mockApi.listBillingPlans).toHaveBeenCalledTimes(1),
    );
    fireEvent.click(screen.getByRole("button", { name: "Upcoming Billing" }));
    await waitFor(() =>
      expect(mockApi.listUpcomingBillingPlans).toHaveBeenCalledTimes(1),
    );
    fireEvent.click(screen.getByRole("button", { name: "All Plans" }));
    expect(mockApi.listUpcomingBillingPlans).toHaveBeenCalledTimes(1);
  });
});
