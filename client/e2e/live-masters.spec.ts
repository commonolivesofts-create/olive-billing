import { expect, test } from "@playwright/test";

import { hasLiveCredentials, signInLive, uniqueSuffix } from "./fixtures/live";

test.skip(
  !hasLiveCredentials(),
  "Set LIVE_TEST_EMAIL and LIVE_TEST_PASSWORD to run live masters checks.",
);

test.beforeEach(async ({ page }) => {
  await signInLive(page);
});

test("customer create, search, and deactivate use the real backend", async ({
  page,
}) => {
  const suffix = uniqueSuffix();
  const customerName = `Live Customer ${suffix}`;

  await page.goto("/masters");
  await expect(
    page.getByRole("heading", { name: "Masters", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Customers list" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Add Customer" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Customer" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("textbox", { name: /Customer name/i })
    .fill(customerName);
  await dialog
    .getByRole("textbox", { name: /Billing address/i })
    .fill("Synthetic live customer address");
  await dialog.getByRole("textbox", { name: /^Country/i }).fill("IN");
  await dialog.getByRole("textbox", { name: /^State/i }).fill("Maharashtra");
  await dialog
    .getByRole("combobox", { name: /GST type/i })
    .selectOption("UNREGISTERED");
  await dialog.getByRole("combobox", { name: /Currency/i }).selectOption("INR");
  await dialog
    .getByRole("spinbutton", { name: /Payment due days/i })
    .fill("30");

  const createResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/masters/customers" &&
      response.request().method() === "POST",
  );

  await dialog.getByRole("button", { name: "Save Customer" }).click();
  expect((await createResponse).status()).toBe(201);
  await expect(page.getByText("Customer created.")).toBeVisible();

  await page
    .getByRole("searchbox", { name: "Search Customers" })
    .fill(customerName);
  const table = page.getByRole("table", { name: "Customers list" });
  await expect(table).toContainText(customerName);

  const row = page.getByRole("row", { name: new RegExp(customerName) });
  await row.getByRole("button", { name: "Deactivate" }).click();
  const confirmDialog = page.getByRole("dialog", {
    name: "Deactivate Customer",
  });
  await confirmDialog.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("Customer deactivated.")).toBeVisible();
  await expect(table).not.toContainText(customerName);
});

test("tax rate and service create through the real backend", async ({
  page,
}) => {
  const suffix = uniqueSuffix();
  const taxName = `Live Tax ${suffix}`;
  const serviceName = `Live Service ${suffix}`;
  const serviceCode = `LIVE${suffix}`.toUpperCase().slice(0, 20);

  await page.goto("/masters?section=tax-rates");
  await expect(
    page.getByRole("heading", { name: "Masters", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Tax Rates list" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Add Tax rate" }).click();
  const taxDialog = page.getByRole("dialog", { name: "Add Tax rate" });
  await expect(taxDialog).toBeVisible();
  await taxDialog.getByRole("textbox", { name: /Tax name/i }).fill(taxName);
  await taxDialog
    .getByRole("combobox", { name: /Tax treatment/i })
    .selectOption("TAXABLE");
  await taxDialog
    .getByRole("spinbutton", { name: /GST percentage/i })
    .fill("18");
  await taxDialog
    .getByRole("textbox", { name: /Effective from/i })
    .fill("2026-04-01");

  const taxResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/masters/tax-rates" &&
      response.request().method() === "POST",
  );

  await taxDialog.getByRole("button", { name: "Save Tax rate" }).click();
  expect((await taxResponse).status()).toBe(201);
  await expect(page.getByText("Tax rate created.")).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Tax Rates list" }),
  ).toContainText(taxName);

  await page
    .getByRole("navigation", { name: "Masters navigation" })
    .getByRole("button", { name: "Services" })
    .click();
  await expect(
    page.getByRole("table", { name: "Services list" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Add Service" }).click();
  const serviceDialog = page.getByRole("dialog", { name: "Add Service" });
  await expect(serviceDialog).toBeVisible();
  await serviceDialog
    .getByRole("textbox", { name: /Service code/i })
    .fill(serviceCode);
  await serviceDialog
    .getByRole("textbox", { name: /Service name/i })
    .fill(serviceName);
  await serviceDialog
    .getByRole("textbox", { name: /Invoice description/i })
    .fill("Synthetic live service");
  await serviceDialog
    .getByRole("combobox", { name: /Service category/i })
    .selectOption("SOFTWARE");
  await serviceDialog.getByRole("textbox", { name: /SAC code/i }).fill("1234");
  await serviceDialog
    .getByRole("combobox", { name: /^Unit/i })
    .selectOption("Each");
  await serviceDialog
    .getByRole("spinbutton", { name: /Default rate/i })
    .fill("1000");
  await serviceDialog
    .getByRole("combobox", { name: /^Currency/i })
    .selectOption("INR");
  const taxSelect = serviceDialog.getByRole("combobox", {
    name: /Default tax rate/i,
  });
  await expect(
    taxSelect.locator("option", { hasText: taxName }),
  ).toBeAttached();
  await taxSelect.selectOption({ label: taxName });

  const serviceResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/masters/services" &&
      response.request().method() === "POST",
  );

  await serviceDialog.getByRole("button", { name: "Save Service" }).click();
  expect((await serviceResponse).status()).toBe(201);
  await expect(page.getByText("Service created.")).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Services list" }),
  ).toContainText(serviceCode);
});
