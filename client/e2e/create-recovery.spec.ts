import { expect, test, type Page } from "@playwright/test";
import { mockAuthentication } from "./fixtures/auth";

// Browser-only contract fixtures. No backend is contacted.
const requestId = "00000000-0000-4000-8000-000000000001";
const pagination = { page: 1, limit: 100, totalRecords: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
const invoice = {
  id: "1", billingPlanId: null, sourceInvoiceId: null, version: 3,
  status: "DRAFT", invoiceNo: null, financialYear: "2026-27", customerId: "1", customerName: "Acme Labs",
  documentType: "ONE_TIME", invoiceDate: "2026-12-23", dueDate: "2027-01-23", poReference: null,
  periodStart: null, periodEnd: null, currency: "INR", fxRate: null, fxRateDate: null,
  placeOfSupply: "Maharashtra", taxTreatment: "DOMESTIC", bankAccountId: "1", notes: null, terms: null,
  lines: [{ id: "10", lineNo: 1, serviceId: "1", taxRateId: "1", description: "Consulting services", sacCode: "998313",
    unit: "Hour", quantity: "2.000000", unitRate: "1000.000000", discountAmount: "0.000000",
    gstRate: "18.000000", subtotal: "2000.00", taxableAmount: "2000.00", cgstAmount: "180.00",
    sgstUtgstAmount: "180.00", igstAmount: "0.00", lineTotal: "2360.00" }],
  totals: { subtotal: "2000.00", discountTotal: "0.00", taxableTotal: "2000.00", cgstTotal: "180.00",
    sgstUtgstTotal: "180.00", igstTotal: "0.00", roundOff: "0.00", grandTotal: "2360.00", totalInr: "2360.00" },
  snapshot: { tax: { irnApplicability: "PENDING_CONFIRMATION" } }, irn: null, issuedAt: null,
  cancelledAt: null, cancellationReason: null, cancellationReference: null,
  creditTotal: "0.00", debitTotal: "0.00", receivedTotal: "0.00", tdsTotal: "0.00", balance: null,
  paymentStatus: "NOT_APPLICABLE", overdue: false,
  createdAt: "2026-12-23T00:00:00.000Z", updatedAt: "2026-12-23T00:00:00.000Z",
};
const plan = {
  id: "1", version: 3, customerId: "1", customerName: "Acme Labs", name: "Annual support", contractRef: null,
  startDate: "2026-12-01", endDate: "2027-11-30", anchorDate: "2026-12-01", frequency: "MONTHLY",
  billingTiming: "ADVANCE", nextPeriodStart: "2027-01-01", nextBillDate: "2027-01-01",
  nextPeriodEnd: "2027-01-31", nextPeriodPartial: false, currency: "INR", dueDays: 30,
  taxTreatment: "NON_GST", placeOfSupply: null, bankAccountId: null, status: "ACTIVE", active: true,
  predecessorPlanId: null, successorPlanId: null, previousInvoiceReference: null, nextCycleFailed: false,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  lines: [{ serviceId: null, description: "Support", sacCode: null, unit: "Month", quantity: "1",
    unitRate: "1000", discountAmount: "0", taxRateId: null }],
};
const customer = { id: "1", customerCode: "CUS-11111111-2222-3333-4444-555555555555", name: "Acme Labs",
  contact: null, email: null, phone: null, address: "Pune", country: "IN", state: "Maharashtra",
  pin: null, gstin: null, gstType: "UNREGISTERED", currency: "INR", dueDays: 30, active: true,
  createdAt: "2026-12-22T00:00:00.000Z", updatedAt: "2026-12-22T00:00:00.000Z" };
const service = { id: "1", code: "SVC-1", name: "Consulting", description: "Consulting services",
  category: "CONSULTING", sac: "998313", unit: "Hour", rate: "1000.000000", currency: "INR",
  taxRateId: "1", active: true, createdAt: "2026-12-22T00:00:00.000Z", updatedAt: "2026-12-22T00:00:00.000Z" };
const taxRate = { id: "1", name: "GST 18", treatment: "TAXABLE", gstPercent: "18.000000",
  effectiveFrom: "2026-04-01", effectiveTo: null, active: true,
  createdAt: "2026-12-22T00:00:00.000Z", updatedAt: "2026-12-22T00:00:00.000Z" };
const bank = { id: "1", bankName: "Test Bank", accountHolder: "Olive Software", accountNumber: "000000123",
  ifsc: "ABCD0123456", swift: null, branch: "Pune", upiId: null, isDefault: true };

async function installFixtures(page: Page) {
  const unexpected: string[] = [];
  await page.route("**/api/v1/**", async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.startsWith("/api/v1/auth/")) return route.fallback();
    let data: unknown;
    let meta: unknown;
    if (req.method() === "GET" && path === "/api/v1/invoices/1") data = invoice;
    else if (req.method() === "GET" && path === "/api/v1/billing-plans/1") data = plan;
    else if (req.method() === "GET" && path === "/api/v1/masters/customers") { data = [customer]; meta = { pagination }; }
    else if (req.method() === "GET" && path === "/api/v1/masters/services") { data = [service]; meta = { pagination }; }
    else if (req.method() === "GET" && path === "/api/v1/masters/tax-rates") { data = [taxRate]; meta = { pagination }; }
    else if (req.method() === "GET" && path === "/api/v1/settings/banks") data = { banks: [bank] };
    else {
      // Known auxiliary endpoints are explicitly mocked as unavailable for this
      // record-rendering smoke test; their positive paths need separate fixtures.
      const auxiliary = req.method() === "GET" && (
        /^\/api\/v1\/billing-plans\/1\/(schedule|cycles|events)$/.test(path) ||
        path === "/api/v1/invoices/1/emails"
      );
      if (!auxiliary) unexpected.push(`${req.method()} ${path}`);
      return route.fulfill({ status: 404, json: { success: false, message: "Fixture not configured", data: null,
        error: { code: "NOT_FOUND", details: [] }, requestId } });
    }
    return route.fulfill({ status: 200, headers: { "X-Request-Id": requestId },
      json: { success: true, message: "OK", data, ...(meta ? { meta } : {}), requestId } });
  });
  return unexpected;
}


test.beforeEach(async ({ page }) => {
  await mockAuthentication(page);
});

function observeBrowser(page: Page) {
  const errors: string[] = [];
  const failed: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => failed.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText}`));
  return { errors, failed };
}


async function fillPlan(page: Page) {
  await page.getByRole("combobox", { name: "Customer" }).selectOption("1");
  await page.getByRole("textbox", { name: "Plan name" }).fill("Acceptance monthly support");
  await page.getByLabel("Start date").fill("2026-12-01");
  await page.getByRole("textbox", { name: "Description" }).fill("Monthly support");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("1");
  await page.getByRole("spinbutton", { name: "Unit rate" }).fill("1000");
  await page.getByRole("textbox", { name: "Unit" }).fill("Month");
}

async function fillInvoice(page: Page) {
  await page.getByRole("combobox", { name: "Customer" }).selectOption("1");
  await page.getByRole("textbox", { name: "Description" }).fill("Consulting services");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("2");
  await page.getByRole("spinbutton", { name: "Unit rate" }).fill("1000");
  await page.getByRole("textbox", { name: "Unit" }).fill("Hour");
  await page.getByRole("combobox", { name: "Tax treatment" }).selectOption("NON_GST");
}

test("billing plan create: required fields prevent API submission", async ({ page }) => {
  const browser = observeBrowser(page);
  const unexpected = await installFixtures(page);
  let writes = 0;
  await page.route("**/api/v1/billing-plans", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    writes++;
    await route.fulfill({ status: 500, json: { success: false, message: "Unexpected create", data: null, requestId } });
  });
  await page.goto("/billing-plans/new");
  await expect(page.getByRole("heading", { name: "Create Billing Plan", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Create Billing Plan" }).click();
  await expect(page.getByRole("textbox", { name: "Plan name" })).toHaveAttribute("aria-invalid", "true");
  expect(writes).toBe(0);
  expect(unexpected).toEqual([]);
  expect(browser.errors).toEqual([]);
  expect(browser.failed).toEqual([]);
});

test("billing plan create: valid form posts once and navigates to detail", async ({ page }) => {
  const browser = observeBrowser(page);
  const unexpected = await installFixtures(page);
  const writes: unknown[] = [];
  await page.route("**/api/v1/billing-plans", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    writes.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { success: true, message: "Created", data: plan, requestId } });
  });
  await page.goto("/billing-plans/new");
  await fillPlan(page);
  await page.getByRole("button", { name: "Create Billing Plan" }).click();
  await expect(page).toHaveURL(/\/billing-plans\/1$/);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ customerId: "1", name: "Acceptance monthly support", startDate: "2026-12-01" });
  await page.waitForLoadState("networkidle");
  expect(unexpected).toEqual([]);
  expect(browser.errors).toEqual([]);
  expect(browser.failed).toEqual([]);
});

test("billing plan create: server rejection preserves form for correction and retry", async ({ page }) => {
  const browser = observeBrowser(page);
  const unexpected = await installFixtures(page);
  let writes = 0;
  await page.route("**/api/v1/billing-plans", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    writes++;
    if (writes === 1) return route.fulfill({ status: 503, json: { success: false, message: "Service temporarily unavailable", data: null, error: { code: "SERVICE_UNAVAILABLE", details: [] }, requestId } });
    return route.fulfill({ status: 201, json: { success: true, message: "Created", data: plan, requestId } });
  });
  await page.goto("/billing-plans/new");
  await fillPlan(page);
  await page.getByRole("button", { name: "Create Billing Plan" }).click();
  await expect(page.getByRole("alert")).toContainText(/temporarily unavailable/i);
  await expect(page.getByRole("textbox", { name: "Plan name" })).toHaveValue("Acceptance monthly support");
  await page.getByRole("button", { name: "Create Billing Plan" }).click();
  await expect(page).toHaveURL(/\/billing-plans\/1$/);
  expect(writes).toBe(2);
  await page.waitForLoadState("networkidle");
  expect(unexpected).toEqual([]);
  expect(browser.errors).toEqual([]);
  expect(browser.failed).toEqual([]);
});

test("invoice create: valid draft posts and navigates to detail", async ({ page }) => {
  const browser = observeBrowser(page);
  const unexpected = await installFixtures(page);
  const writes: unknown[] = [];
  await page.route("**/api/v1/invoices", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    writes.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { success: true, message: "Created", data: invoice, requestId } });
  });
  await page.goto("/invoices/new");
  await fillInvoice(page);
  await page.getByRole("button", { name: "Create Invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/1$/);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ customerId: "1", documentType: "ONE_TIME" });
  await page.waitForLoadState("networkidle");
  expect(unexpected).toEqual([]);
  expect(browser.errors).toEqual([]);
  expect(browser.failed).toEqual([]);
});
