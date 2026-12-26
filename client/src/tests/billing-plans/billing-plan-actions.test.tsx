import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import BillingPlanGenerateSection from "../../pages/billing-plans/BillingPlanGenerateSection";
import BillingPlanPauseSection from "../../pages/billing-plans/BillingPlanPauseSection";
import BillingPlanResumeSection from "../../pages/billing-plans/BillingPlanResumeSection";
import BillingPlanRenewSection from "../../pages/billing-plans/BillingPlanRenewSection";

const mocks = vi.hoisted(() => ({
  generate: vi.fn(), pause: vi.fn(), resume: vi.fn(), renew: vi.fn(), navigate: vi.fn(),
  schedule: { isPending: false, isError: false, data: { data: { periods: [{
    periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01",
    canGenerate: true, partial: false, requiresReview: false,
  }] } } },
}));
vi.mock("react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("../../hooks/useMasters", () => ({
  useMasterListQuery: () => ({ data: { data: [{ id: "20", name: "Support" }] }, isPending: false, isError: false }),
  useTaxRateOptionsQuery: () => ({ data: [{ id: "30", name: "GST 18%" }], isPending: false, isError: false }),
}));
vi.mock("../../hooks/useSettings", () => ({
  useBankAccountsQuery: () => ({ data: { banks: [{ id: "40", bankName: "Main Bank", isDefault: true }] }, isPending: false, isError: false }),
}));
vi.mock("../../hooks/useBillingPlans", () => ({
  useBillingPlanScheduleQuery: () => mocks.schedule,
  useGenerateBillingPlanDraftMutation: () => ({ mutateAsync: mocks.generate, isPending: false, isError: false }),
  usePauseBillingPlanMutation: () => ({ mutateAsync: mocks.pause, isPending: false, isError: false }),
  useResumeBillingPlanMutation: () => ({ mutateAsync: mocks.resume, isPending: false, isError: false }),
  useRenewBillingPlanMutation: () => ({ mutateAsync: mocks.renew, isPending: false, isError: false }),
}));

const basePlan = {
  id: "101", version: 3, status: "ACTIVE", active: true, name: "Test Plan",
  customerId: "11", currency: "INR", startDate: "2026-01-01", endDate: null,
  nextPeriodStart: "2027-01-01", successorPlanId: null, predecessorPlanId: null,
  contractRef: null, frequency: "MONTHLY", billingTiming: "ADVANCE", dueDays: 30,
  taxTreatment: "NON_GST", placeOfSupply: null, bankAccountId: null,
  previousInvoiceReference: null,
  lines: [{ serviceId: null, description: "Service fee", unit: "EA", quantity: "1", unitRate: "100", discountAmount: "0", sacCode: null, taxRateId: null }],
} as unknown as BillingPlanDetail;
const planWith = (changes: Partial<BillingPlanDetail>): BillingPlanDetail => ({ ...basePlan, ...changes });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.generate.mockResolvedValue({ data: { id: "900", status: "GENERATED" } });
  mocks.pause.mockResolvedValue({ data: {} });
  mocks.resume.mockResolvedValue({ data: {} });
  mocks.renew.mockResolvedValue({ data: { id: "202" } });
  mocks.schedule.data.data.periods = [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", canGenerate: true, partial: false, requiresReview: false }];
});

describe("Step 9G billing plan action UI", () => {
  it("Generate: requires explicit confirmation and submits the current ETag", async () => {
    render(<BillingPlanGenerateSection plan={basePlan} />);
    const button = screen.getByRole("button", { name: "Generate draft" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByLabelText(/I confirm this manual invoice draft generation/i));
    fireEvent.click(button);
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledWith({
      id: "101", ifMatch: '"3"', input: { periodStart: "2026-12-01", fxRate: null, fxRateDate: null, confirmPartialFullRate: false },
    }));
  });
  it("Generate: disables generation for paused plans", () => {
    render(<BillingPlanGenerateSection plan={planWith({ status: "PAUSED" })} />);
    expect(screen.queryByRole("button", { name: "Generate draft" })).toBeNull();
  });
  it("Generate: blocks periods requiring review", () => {
    mocks.schedule.data.data.periods[0].requiresReview = true;
    render(<BillingPlanGenerateSection plan={basePlan} />);
    fireEvent.click(screen.getByLabelText(/I confirm this manual invoice draft generation/i));
    expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(true);
  });
  it("Pause: only active plans can be paused", () => {
    render(<BillingPlanPauseSection plan={planWith({ status: "PAUSED" })} />);
    expect(screen.queryByRole("button", { name: "Pause plan" })).toBeNull();
  });
  it("Pause: requires date, reason and confirmation; submits ETag", async () => {
    render(<BillingPlanPauseSection plan={basePlan} />);
    const section = screen.getByRole("region", { name: "Pause billing plan" });
    const button = within(section).getByRole("button", { name: "Pause plan" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(section).getByLabelText(/Effective date/i), { target: { value: "2026-12-24" } });
    fireEvent.change(within(section).getByLabelText(/Reason/i), { target: { value: "Customer requested hold" } });
    fireEvent.click(within(section).getByLabelText(/I confirm this billing plan should be paused/i));
    fireEvent.click(button);
    await waitFor(() => expect(mocks.pause).toHaveBeenCalledWith({
      id: "101", ifMatch: '"3"', input: { effectiveDate: "2026-12-24", reason: "Customer requested hold" },
    }));
  });
  it("Resume: only paused plans can resume", () => {
    render(<BillingPlanResumeSection plan={basePlan} />);
    expect(screen.queryByRole("button", { name: "Resume plan" })).toBeNull();
  });
  it("Resume: requires date, reason and confirmation; submits ETag", async () => {
    render(<BillingPlanResumeSection plan={planWith({ status: "PAUSED" })} />);
    const section = screen.getByRole("region", { name: "Resume billing plan" });
    const button = within(section).getByRole("button", { name: "Resume plan" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(section).getByLabelText(/Effective date/i), { target: { value: "2026-12-24" } });
    fireEvent.change(within(section).getByLabelText(/Reason/i), { target: { value: "Customer resumed service" } });
    fireEvent.click(within(section).getByLabelText(/I confirm this billing plan should be resumed/i));
    fireEvent.click(button);
    await waitFor(() => expect(mocks.resume).toHaveBeenCalledWith({
      id: "101", ifMatch: '"3"', input: { effectiveDate: "2026-12-24", reason: "Customer resumed service" },
    }));
  });
  it("Renew: hides renewal for an already-renewed plan", () => {
    const { container } = render(<BillingPlanRenewSection plan={planWith({ status: "RENEWED", successorPlanId: "202" })} />);
    expect(container.firstChild).toBeNull();
  });
  it("Renew: refuses submission when successor cursor is absent", () => {
    render(<BillingPlanRenewSection plan={planWith({ nextPeriodStart: null })} />);
    expect(screen.getByRole("button", { name: "Confirm renewal" }).hasAttribute("disabled")).toBe(true);
    expect(mocks.renew).not.toHaveBeenCalled();
  });
  it("Renew: requires confirmation and a reason", () => {
    render(<BillingPlanRenewSection plan={basePlan} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm renewal" }));
    expect(screen.getByText(/Enter a reason between 1 and 500 characters/i)).toBeTruthy();
    expect(screen.getByText(/Confirm the renewal before proceeding/i)).toBeTruthy();
    expect(mocks.renew).not.toHaveBeenCalled();
  });
});
