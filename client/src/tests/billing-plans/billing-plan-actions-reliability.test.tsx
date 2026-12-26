import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import BillingPlanGenerateSection from "../../pages/billing-plans/BillingPlanGenerateSection";
import BillingPlanPauseSection from "../../pages/billing-plans/BillingPlanPauseSection";
import BillingPlanResumeSection from "../../pages/billing-plans/BillingPlanResumeSection";
import BillingPlanRenewSection from "../../pages/billing-plans/BillingPlanRenewSection";

const m = vi.hoisted(() => ({
  generate: vi.fn(), pause: vi.fn(), resume: vi.fn(), renew: vi.fn(), navigate: vi.fn(),
  sessionGeneration: vi.fn(() => 1),
  schedule: { isPending: false, isError: false, data: { data: { periods: [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", canGenerate: true, partial: false, requiresReview: false }] } } },
}));
vi.mock("react-router", () => ({ useNavigate: () => m.navigate }));
vi.mock("../../api/sessionEvents", () => ({ getSessionGeneration: () => m.sessionGeneration() }));
vi.mock("../../hooks/useMasters", () => ({
  useMasterListQuery: () => ({ data: { data: [{ id: "20", name: "Support" }] }, isPending: false, isError: false }),
  useTaxRateOptionsQuery: () => ({ data: [{ id: "30", name: "GST 18%" }], isPending: false, isError: false }),
}));
vi.mock("../../hooks/useSettings", () => ({
  useBankAccountsQuery: () => ({ data: { banks: [{ id: "40", bankName: "Main Bank", isDefault: true }] }, isPending: false, isError: false }),
}));
vi.mock("../../hooks/useBillingPlans", () => ({
  useBillingPlanScheduleQuery: () => m.schedule,
  useGenerateBillingPlanDraftMutation: () => ({ mutateAsync: m.generate, isPending: false, isError: false }),
  usePauseBillingPlanMutation: () => ({ mutateAsync: m.pause, isPending: false, isError: false }),
  useResumeBillingPlanMutation: () => ({ mutateAsync: m.resume, isPending: false, isError: false }),
  useRenewBillingPlanMutation: () => ({ mutateAsync: m.renew, isPending: false, isError: false }),
}));
const base = {
  id: "101", version: 3, status: "ACTIVE", active: true, name: "Test Plan", customerId: "11", currency: "INR", startDate: "2026-01-01", endDate: null,
  nextPeriodStart: "2027-01-01", successorPlanId: null, predecessorPlanId: null, contractRef: null, frequency: "MONTHLY", billingTiming: "ADVANCE", dueDays: 30,
  taxTreatment: "NON_GST", placeOfSupply: null, bankAccountId: null, previousInvoiceReference: null,
  lines: [{ serviceId: null, description: "Service fee", unit: "EA", quantity: "1", unitRate: "100", discountAmount: "0", sacCode: null, taxRateId: null }],
} as unknown as BillingPlanDetail;

function completeRenewal() {
  render(<BillingPlanRenewSection plan={base} />);
  fireEvent.change(screen.getByLabelText(/Reason \(required\)/i), { target: { value: "Annual renewal" } });
  fireEvent.click(screen.getByLabelText(/I confirm that this creates a new successor/i));
  fireEvent.click(screen.getByRole("button", { name: "Confirm renewal" }));
}
function completePauseOrResume(action: "pause" | "resume") {
  if (action === "pause") render(<BillingPlanPauseSection plan={base} />);
  else render(<BillingPlanResumeSection plan={{ ...base, status: "PAUSED" }} />);
  fireEvent.change(screen.getByLabelText(/Effective date/i), { target: { value: "2026-12-24" } });
  fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: "Customer request" } });
  fireEvent.click(screen.getByLabelText(action === "pause" ? /I confirm this billing plan should be paused/i : /I confirm this billing plan should be resumed/i));
  fireEvent.click(screen.getByRole("button", { name: action === "pause" ? "Pause plan" : "Resume plan" }));
}
beforeEach(() => {
  vi.clearAllMocks();
  m.sessionGeneration.mockReturnValue(1);
  m.generate.mockResolvedValue({ data: { id: "900", status: "GENERATED" } });
  m.pause.mockResolvedValue({ data: {} });
  m.resume.mockResolvedValue({ data: {} });
  m.renew.mockResolvedValue({ data: { id: "202" } });
});

describe("Step 9G.5C reliability UI", () => {
  it("Generate: a rejected request does not claim a successful cycle", async () => {
    m.generate.mockRejectedValue(new Error("Server error"));
    render(<BillingPlanGenerateSection plan={base} />);
    fireEvent.click(screen.getByLabelText(/I confirm this manual invoice draft generation/i));
    fireEvent.click(screen.getByRole("button", { name: "Generate draft" }));
    await waitFor(() => expect(m.generate).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Billing cycle 900 recorded/i)).toBeNull();
  });
  it("Pause: rejected mutation does not display success", async () => {
    m.pause.mockRejectedValue(new Error("Server error"));
    completePauseOrResume("pause");
    await waitFor(() => expect(m.pause).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Billing plan paused\. Plan details/i)).toBeNull();
  });
  it("Resume: rejected mutation does not display success", async () => {
    m.resume.mockRejectedValue(new Error("Server error"));
    completePauseOrResume("resume");
    await waitFor(() => expect(m.resume).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Billing plan resumed\. Plan details/i)).toBeNull();
  });
  it("Renew: 412 version conflict blocks further submission and offers reload", async () => {
    m.renew.mockRejectedValue({ status: 412 });
    completeRenewal();
    await waitFor(() => expect(screen.getByText(/Plan changed or is no longer eligible/i)).toBeTruthy());
    expect(screen.getByRole("button", { name: "Reload latest plan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm renewal" }).hasAttribute("disabled")).toBe(true);
    expect(m.renew).toHaveBeenCalledTimes(1);
  });
  it("Renew: successful mutation navigates to successor detail", async () => {
    completeRenewal();
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/billing-plans/202"));
    expect(m.renew).toHaveBeenCalledWith(expect.objectContaining({ id: "101", ifMatch: '"3"' }));
  });
  it("Renew: a changed session prevents navigation after success", async () => {
    m.renew.mockImplementation(async () => {
      m.sessionGeneration.mockReturnValue(2);
      return { data: { id: "202" } };
    });
    completeRenewal();
    await waitFor(() => expect(m.renew).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirm renewal" }).textContent).toBe("Confirm renewal"));
    expect(m.navigate).not.toHaveBeenCalled();
  });
});
