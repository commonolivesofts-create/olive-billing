import { expect, test } from "@playwright/test";
import { mockAuthentication } from "./fixtures/auth";

test.beforeEach(async ({ page }) => {
  await mockAuthentication(page);
  await page.route("**/api/v1/reports/dashboard?*", route => {
    const empty = {items:[],pagination:{page:1,limit:25,totalRecords:0,totalPages:0,hasNextPage:false,hasPreviousPage:false}};
    return route.fulfill({json:{success:true,message:"OK",requestId:"report-fixture",data:{asOf:"2026-12-26",currencySummary:[],upcomingRenewals:empty,dueBillingPlans:empty,dueDrafts:empty,issuedInvoices:empty,unpaidInvoices:empty,overdueInvoices:empty}}});
  });
});
const available = ["Invoices", "Billing Plans", "Reports", "Payments"];

test("desktop dashboard and navigation reflect the approved foundation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("banner").getByText("Olive Billing", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Currency summaries" }),
  ).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  const nav = page.getByRole("navigation", {
    name: "Primary navigation",
    exact: true,
  });
  await expect(
    nav.getByRole("link", { name: "Dashboard", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  for (const name of available) {
  const item = nav.getByRole("link", { name, exact: true });

  await expect(item).toBeVisible();
  await expect(item).toHaveAttribute(
    "href",
    name === "Invoices" ? "/invoices" : name === "Reports" ? "/reports" : name === "Payments" ? "/payments" : "/billing-plans",
  );
  await expect(item).not.toHaveAttribute("aria-disabled", "true");
}
  await expect(
    page.getByRole("button", { name: "Menu", exact: true }),
  ).toBeHidden();
  expect(errors).toEqual([]);
});

test("desktop keyboard skip link moves focus to main content", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "Dashboard",
      level: 1,
    }),
  ).toBeVisible();

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("mobile menu supports keyboard, outside click and navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /^(Menu|Close)$/ });
  const nav = page.locator('nav[aria-label="Mobile primary navigation"]');
  await expect(
    page.getByRole("navigation", { name: "Primary navigation", exact: true }),
  ).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(nav).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(
    nav.getByRole("link", { name: "Dashboard", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.mouse.click(5, 400);
  await expect(nav).toBeHidden();
  await toggle.click();
  await nav.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

for (const width of [320, 768, 1024, 1440]) {
  test(`dashboard fits a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    if (width < 1024) {
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      await expect(menu).toBeVisible();
      const bounds = await menu.boundingBox();
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      await menu.click();
      const nav = page.getByRole("navigation", {
        name: "Mobile primary navigation",
      });
      await expect(nav).toBeVisible();
      const navBounds = await nav.boundingBox();
      expect(navBounds?.x).toBeGreaterThanOrEqual(0);
      expect(
        (navBounds?.x ?? width) + (navBounds?.width ?? width),
      ).toBeLessThanOrEqual(width);
    } else {
      await expect(
        page.getByRole("navigation", {
          name: "Primary navigation",
          exact: true,
        }),
      ).toBeVisible();
    }
  });
}

test("dashboard reloads and unknown routes recover to home", async ({
  page,
}) => {
  await page.goto("/");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();
  await page.goto("/foundation-unknown-route");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Return to home" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();
});

test("Payments navigation opens the issued invoice selector", async ({ page }) => {
  const pagination = {page:1,limit:25,totalRecords:0,totalPages:0,hasNextPage:false,hasPreviousPage:false};
  await page.route("**/api/v1/invoices?*", route => route.fulfill({json:{success:true,message:"OK",requestId:"payments-fixture",data:[],meta:{pagination}}}));
  await page.route("**/api/v1/masters/customers?*", route => route.fulfill({json:{success:true,message:"OK",requestId:"customers-fixture",data:[],meta:{pagination:{...pagination,limit:100}}}}));
  await page.goto("/");
  await page.getByRole("navigation", {name:"Primary navigation",exact:true}).getByRole("link", {name:"Payments",exact:true}).click();
  await expect(page).toHaveURL(/\/payments$/);
  await expect(page.getByRole("heading", {name:"Payments",level:1})).toBeVisible();
  await expect(page.getByText("No issued invoices found.")).toBeVisible();
});
