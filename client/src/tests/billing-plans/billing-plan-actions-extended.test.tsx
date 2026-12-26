import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { BillingPlanDetail } from "../../api/billingPlans.schemas";
import BillingPlanGenerateSection from "../../pages/billing-plans/BillingPlanGenerateSection";
import BillingPlanPauseSection from "../../pages/billing-plans/BillingPlanPauseSection";
import BillingPlanResumeSection from "../../pages/billing-plans/BillingPlanResumeSection";
import BillingPlanRenewSection from "../../pages/billing-plans/BillingPlanRenewSection";

const m = vi.hoisted(() => ({
  generate: vi.fn(), pause: vi.fn(), resume: vi.fn(), renew: vi.fn(), navigate: vi.fn(),
  schedule: { isPending: false, isError: false, data: { data: { periods: [{ periodStart: "2026-12-01", periodEnd: "2026-12-31", scheduledDate: "2026-12-01", canGenerate: true, partial: false, requiresReview: false }] } } },
}));
vi.mock("react-router", () => ({ useNavigate: () => m.navigate }));
vi.mock("../../hooks/useMasters", () => ({
  useMasterListQuery: () => ({ data: { data: [{ id: "20", name: "Support" }] }, isPending: false, isError: false }),
  useTaxRateOptionsQuery: () => ({ data: [{ id: "30", name: "GST 18%" }], isPending: false, isError: false }),
}));
vi.mock("../../hooks/useSettings", () => ({ useBankAccountsQuery: () => ({ data: { banks: [{ id: "40", bankName: "Main Bank", isDefault: true }] }, isPending: false, isError: false }) }));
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
beforeEach(() => {
  vi.clearAllMocks();
  m.generate.mockResolvedValue({ data: { id: "900", status: "GENERATED" } });
  m.pause.mockResolvedValue({ data: {} });
  m.resume.mockResolvedValue({ data: {} });
  m.renew.mockResolvedValue({ data: { id: "202" } });
  m.schedule.data.data.periods[0].partial = false;
});
describe("Step 9G.5B extended action UI", () => {
  it("Generate: partial period requires explicit full-rate acknowledgement", () => {
    m.schedule.data.data.periods[0].partial = true;
    render(<BillingPlanGenerateSection plan={base} />);
    fireEvent.click(screen.getByLabelText(/I confirm this manual invoice draft generation/i));
    expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByLabelText(/I understand this partial period/i));
    expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(false);
  });
  it("Generate: foreign currency requires FX rate and FX date", () => {
    render(<BillingPlanGenerateSection plan={{ ...base, currency: "USD" }} />);
    fireEvent.click(screen.getByLabelText(/I confirm this manual invoice draft generation/i));
    const button = screen.getByRole("button", { name: "Generate draft" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/Approved FX rate/i), { target: { value: "82.5" } });
    fireEvent.change(screen.getByLabelText(/FX rate date/i), { target: { value: "2026-12-24" } });
    expect(button.hasAttribute("disabled")).toBe(false);
  });
  it("Pause: rejects blank reason even after confirmation", () => {
    render(<BillingPlanPauseSection plan={base} />);
    fireEvent.change(screen.getByLabelText(/Effective date/i), { target: { value: "2026-12-24" } });
    fireEvent.click(screen.getByLabelText(/I confirm this billing plan should be paused/i));
    expect(screen.getByRole("button", { name: "Pause plan" }).hasAttribute("disabled")).toBe(true);
    expect(m.pause).not.toHaveBeenCalled();
  });
  it("Resume: rejects blank reason even after confirmation", () => {
    render(<BillingPlanResumeSection plan={{ ...base, status: "PAUSED" }} />);
    fireEvent.change(screen.getByLabelText(/Effective date/i), { target: { value: "2026-12-24" } });
    fireEvent.click(screen.getByLabelText(/I confirm this billing plan should be resumed/i));
    expect(screen.getByRole("button", { name: "Resume plan" }).hasAttribute("disabled")).toBe(true);
    expect(m.resume).not.toHaveBeenCalled();
  });
  it("Renew: tax treatment, bank, service and tax rate use dropdowns", () => {
    render(<BillingPlanRenewSection plan={base} />);
    expect(screen.getByRole("combobox", { name: "Tax treatment" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Bank account" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Service 1" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Tax rate 1" })).toBeTruthy();
  });
  it("Renew: a linked successor prevents renewal", () => {
    const { container } = render(<BillingPlanRenewSection plan={{ ...base, successorPlanId: "202" }} />);
    expect(container.firstChild).toBeNull();
  });
  it("Renew: requires a valid successor start date", () => {
    render(<BillingPlanRenewSection plan={{ ...base, nextPeriodStart: null }} />);
    expect(screen.getByRole("button", { name: "Confirm renewal" }).hasAttribute("disabled")).toBe(true);
  });
  it("Renew: never calls the API without confirmation", async () => {
    render(<BillingPlanRenewSection plan={base} />);
    fireEvent.change(screen.getByLabelText(/Reason \(required\)/i), { target: { value: "Renew annual agreement" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm renewal" }));
    await waitFor(() => expect(screen.getByText(/Confirm the renewal before proceeding/i)).toBeTruthy());
    expect(m.renew).not.toHaveBeenCalled();
  });
});
