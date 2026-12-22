import { expect, test } from "@playwright/test";
import { mockAuthentication } from "./fixtures/auth";

test.beforeEach(async ({ page }) => {
  await mockAuthentication(page);
});

for (const [width, label] of [
  [375, "mobile"],
  [768, "tablet"],
  [1440, "desktop"],
] as const) {
  test(`${label}: masters sections remain usable without page overflow`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/masters");
    await expect(page.getByRole("heading", { name: "Masters" })).toBeVisible();
    for (const section of ["Customers", "Services", "Tax Rates"]) {
      await page
        .getByRole("navigation", { name: "Masters navigation" })
        .getByRole("button", { name: section })
        .click();
      await expect(
        page.getByRole("table", { name: `${section} list` }),
      ).toBeAttached();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole("button", { name: "Add Tax rate" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Tax name" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });
}

test("authenticated user can reach both protected masters paths", async ({
  page,
}) => {
  await page.goto("/customers");
  await expect(page.getByRole("heading", { name: "Masters" })).toBeVisible();
  await page.goto("/masters?section=services");
  await expect(
    page.getByRole("table", { name: "Services list" }),
  ).toBeAttached();
});

test("unauthenticated user cannot access masters", async ({ page }) => {
  await page.unroute("**/api/v1/auth/**");
  await mockAuthentication(page, false);
  await page.goto("/masters");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Masters" })).toHaveCount(0);
});

test("keyboard can activate section and close the form", async ({ page }) => {
  await page.goto("/masters");
  const services = page
    .getByRole("navigation", { name: "Masters navigation" })
    .getByRole("button", { name: "Services" });
  await services.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("table", { name: "Services list" }),
  ).toBeAttached();
  const add = page.getByRole("button", { name: "Add Service" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(add).toBeFocused();
});
