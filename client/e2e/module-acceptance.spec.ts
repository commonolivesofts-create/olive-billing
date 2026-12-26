import { expect, test, type Page } from "@playwright/test";
import { mockAuthentication } from "./fixtures/auth";

const requestId = "00000000-0000-4000-8000-000000000001";
const headers = { "Cache-Control": "no-store", "X-Request-Id": requestId };

async function mockBusinessApis(page: Page) {
  const requests: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/auth/") || path.startsWith("/api/v1/masters/")) return route.fallback();
    requests.push(`${request.method()} ${path}`);
    const collection = /^\/api\/v1\/(invoices|billing-plans)$/.test(path);
    const status = collection ? 200 : 404;
    await route.fulfill({
      status,
      headers,
      json: collection
        ? { success: true, message: "OK", data: [], meta: { pagination: { page: 1, limit: 25, totalRecords: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } }, requestId }
        : { success: false, message: "Fixture record unavailable", data: null, error: { code: "NOT_FOUND", details: [] }, requestId },
    });
  });
  return requests;
}

function watchBrowser(page: Page) {
  const errors: string[] = [];
  const unmocked: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => unmocked.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText}`));
  return { errors, unmocked };
}

test.beforeEach(async ({ page }) => {
  await mockAuthentication(page);
  await mockBusinessApis(page);
});

const renderedRoutes = [
  ["/settings", "Settings"],
  ["/masters", "Masters"],
  ["/customers", "Masters"],
  ["/invoices", "Invoices"],
  ["/invoices/new", "Create Invoice"],
  ["/billing-plans", "Billing Plans"],
  ["/billing-plans/new", "Create Billing Plan"],
] as const;

for (const [path, heading] of renderedRoutes) {
  test(`${path}: lazy route renders and survives a hard refresh`, async ({ page }) => {
    const browser = watchBrowser(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    expect(browser.errors).toEqual([]);
    expect(browser.unmocked).toEqual([]);
  });
}


for (const path of [
  "/invoices/1",
  "/invoices/1/edit",
  "/billing-plans/1",
  "/billing-plans/1/edit",
]) {
  test(`${path}: protected detail route handles a missing fixture record`, async ({ page }) => {
    const browser = watchBrowser(page);

    await page.goto(path);

    await expect(
      page.getByRole("heading", {
        name: /Unable to load (invoice|billing plan)/i,
      }),
    ).toBeVisible();

    await page.waitForLoadState("networkidle");

    await page.reload();

    await expect(
      page.getByRole("heading", {
        name: /Unable to load (invoice|billing plan)/i,
      }),
    ).toBeVisible();

    await page.waitForLoadState("networkidle");

    expect(browser.errors).toEqual([]);
    expect(browser.unmocked).toEqual([]);
  });
}


test("cross-module navigation preserves the protected layout", async ({ page }) => {
  const browser = watchBrowser(page);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary navigation", exact: true });
  for (const [name, path, heading] of [
    ["Settings", "/settings", "Settings"],
    ["Masters", "/masters", "Masters"],
    ["Customers", "/customers", "Masters"],
    ["Invoices", "/invoices", "Invoices"],
    ["Billing Plans", "/billing-plans", "Billing Plans"],
    ["Dashboard", "/", "Dashboard"],
  ] as const) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/" : path}$`));
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
  }
  expect(browser.errors).toEqual([]);
  expect(browser.unmocked).toEqual([]);
});
