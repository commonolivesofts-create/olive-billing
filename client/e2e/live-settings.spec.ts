import { expect, test, type Page } from "@playwright/test";

import { hasLiveCredentials, signInLive, uniqueSuffix } from "./fixtures/live";

test.skip(
  !hasLiveCredentials(),
  "Set LIVE_TEST_EMAIL and LIVE_TEST_PASSWORD to run live settings checks.",
);

test.beforeEach(async ({ page }) => {
  await signInLive(page);
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Settings", level: 1 }),
  ).toBeVisible();
});

async function openSection(page: Page, label: string) {
  await page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("button", { name: label })
    .click();
}

test("company profile and image assets save to the real backend and reload", async ({
  page,
}) => {
  await expect(
    page.getByRole("heading", { name: "Company Profile" }),
  ).toBeVisible();

  await page.getByLabel(/Legal Name/i).fill("Olive Software Private Limited");
  await page.getByLabel(/GSTIN/i).fill("27ABCDE1234F1Z5");
  await page.getByLabel("PAN", { exact: true }).fill("ABCDE1234F");
  await page.getByLabel(/Billing Address/i).fill("Synthetic live test address");
  await page.getByLabel(/State/i).fill("Maharashtra");
  await page.getByLabel(/PIN Code/i).fill("411045");
  await page.getByLabel(/Email/i).fill("billing@example.invalid");

  const assetFile = "e2e/fixtures/sample-logo.png";
  await page.getByLabel("Upload Company Logo").setInputFiles(assetFile);
  await expect(page.getByAltText("Company Logo preview")).toBeVisible();
  await page.getByLabel("Upload Authorized Signature").setInputFiles(assetFile);
  await expect(page.getByAltText("Authorized Signature preview")).toBeVisible();

  const saveResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/settings/company" &&
      response.request().method() === "PUT",
  );

  await page.getByRole("button", { name: "Save Company Profile" }).click();
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByText("Company profile saved.")).toBeVisible();

  const assetResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.startsWith("/api/v1/settings/assets/") &&
      response.request().method() === "GET",
  );

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Company Profile" }),
  ).toBeVisible();
  await expect(page.getByLabel(/Legal Name/i)).toHaveValue(
    "Olive Software Private Limited",
  );
  await expect(page.getByAltText("Company Logo preview")).toBeVisible();
  await expect(page.getByAltText("Authorized Signature preview")).toBeVisible();
  expect((await assetResponse).status()).toBe(200);
});

test("invoice settings save to the real backend and reload", async ({
  page,
}) => {
  await openSection(page, "Invoice Settings");

  await page.getByLabel(/Financial Year/i).fill("2026-27");
  await page.getByLabel(/Invoice Prefix/i).fill("INV");
  await page.getByLabel(/Credit Note Prefix/i).fill("CN");
  await page.getByLabel(/Debit Note Prefix/i).fill("DN");
  await page.getByLabel(/Starting Number/i).fill("1");
  await page.getByLabel(/Padding/i).fill("4");
  await page.getByLabel(/Due Days/i).fill("30");
  await page.getByLabel(/Currency/i).fill("INR");
  await page.getByLabel(/Terms/i).fill("Payment due within 30 days");
  await page.getByLabel(/Notes/i).fill("Thank you for your business");
  await page.getByLabel(/Invoice Footer/i).fill("Registered office Pune");

  const saveResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/settings/billing" &&
      response.request().method() === "PUT",
  );

  await page.getByRole("button", { name: "Save Invoice Settings" }).click();
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByText("Invoice settings saved.")).toBeVisible();

  await page.reload();
  await openSection(page, "Invoice Settings");
  await expect(page.getByLabel(/Financial Year/i)).toHaveValue("2026-27");
  await expect(page.getByLabel(/Invoice Prefix/i)).toHaveValue("INV");
  await expect(page.getByLabel(/Invoice Footer/i)).toHaveValue(
    "Registered office Pune",
  );
});

test("bank accounts create, update, set default, and delete through the real backend", async ({
  page,
}) => {
  await openSection(page, "Bank Details");

  const suffix = uniqueSuffix();
  const bankA = `Live Bank A ${suffix}`;
  const bankB = `Live Bank B ${suffix}`;
  const accountA = `${Date.now()}01`;
  const accountB = `${Date.now()}02`;

  async function createBank(name: string, accountNumber: string) {
    await page
      .getByRole("button", { name: "Add Bank Account" })
      .first()
      .click();
    await page.getByLabel(/Bank Name/i).fill(name);
    await page
      .getByLabel(/Account Holder/i)
      .fill("Olive Software Private Limited");
    await page.getByLabel(/Account Number/i).fill(accountNumber);
    await page.getByLabel(/IFSC/i).fill("HDFC0001234");
    await page.getByLabel(/Branch/i).fill("Pune");
    await page.getByRole("button", { name: "Save Bank Account" }).click();
    await expect(page.getByText("Bank account added.")).toBeVisible();
    await expect(
      page.getByRole("article", { name: `${name} account` }),
    ).toBeVisible();
  }

  await createBank(bankA, accountA);
  await createBank(bankB, accountB);

  const cardB = page.getByRole("article", { name: `${bankB} account` });
  await cardB.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel(/Branch/i).fill("Mumbai");
  await page.getByRole("button", { name: "Update Bank Account" }).click();
  await expect(page.getByText("Bank account updated.")).toBeVisible();
  await expect(cardB).toContainText("Mumbai");

  await cardB.getByRole("button", { name: "Set as Default" }).click();
  await expect(
    page.getByText(`${bankB} is now the default bank account.`),
  ).toBeVisible();
  await expect(cardB).toContainText("Default");

  for (const name of [bankA, bankB]) {
    const card = page.getByRole("article", { name: `${name} account` });
    await card.getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete bank account" });
    await dialog.getByRole("button", { name: "Delete Bank Account" }).click();
    await expect(page.getByText("Bank account deleted.")).toBeVisible();
    await expect(card).toHaveCount(0);
  }
});

test("GST and export settings save to the real backend and reload", async ({
  page,
}) => {
  await openSection(page, "GST / Export");

  await page
    .getByRole("combobox", { name: /IRN Applicability/i })
    .selectOption("APPLICABLE");
  await page
    .getByRole("combobox", { name: /Export Tax Treatment/i })
    .selectOption("LUT_WITHOUT_IGST");
  await page.getByLabel(/LUT Reference/i).fill("AD270326000001A");
  await page.getByLabel(/LUT Valid From/i).fill("2026-04-01");
  await page.getByLabel(/LUT Valid To/i).fill("2027-03-31");

  const saveResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/settings/tax" &&
      response.request().method() === "PUT",
  );

  await page
    .getByRole("button", { name: "Save GST / Export Settings" })
    .click();
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByText("GST / Export settings saved.")).toBeVisible();

  await page.reload();
  await openSection(page, "GST / Export");
  await expect(
    page.getByRole("combobox", { name: /IRN Applicability/i }),
  ).toHaveValue("APPLICABLE");
  await expect(page.getByLabel(/LUT Reference/i)).toHaveValue(
    "AD270326000001A",
  );
});

test("SMTP settings save, keep the password write-only, and reload", async ({
  page,
}) => {
  await openSection(page, "Email Settings");

  await expect(page.getByLabel(/^Host/i)).toBeVisible();
  await page.getByLabel(/^Host/i).fill("smtp.example.invalid");
  await page.getByLabel(/^Port/i).fill("587");
  await page.getByLabel(/^Username/i).fill("live@example.invalid");
  await page.getByLabel(/^Password\s*\*?$/i).fill("synthetic-smtp-password");
  await page.getByLabel(/^From Name/i).fill("Olive Billing Live");
  await page.getByLabel(/^From Email/i).fill("billing@example.invalid");

  const saveResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/settings/email" &&
      response.request().method() === "PUT",
  );

  await page.getByRole("button", { name: "Save Email Settings" }).click();
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByText("Email settings saved.")).toBeVisible();

  await page.reload();
  await openSection(page, "Email Settings");
  await expect(page.getByLabel(/^Host/i)).toHaveValue("smtp.example.invalid");
  await expect(page.getByLabel(/^Password\s*\*?$/i)).toHaveValue("");
  await expect(
    page.getByText(
      "A password is saved on the server. Leave blank to keep the existing password.",
    ),
  ).toBeVisible();
});
