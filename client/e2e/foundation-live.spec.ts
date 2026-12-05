import { expect, test, type Page, type Response } from "@playwright/test";

const fixture = "/e2e/fixtures/foundation.html";

test("native dialog is modal and restores focus after Escape and backdrop click", async ({
  page,
}) => {
  await page.goto(fixture);
  const opener = page.getByRole("button", { name: "Open dialog", exact: true });
  const dialog = page.getByRole("dialog", { name: "Native dialog" });
  await opener.click();
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
    true,
  );
  await expect(dialog).toHaveAccessibleDescription(
    "Browser dialog description",
  );
  await expect(
    dialog.getByRole("heading", { name: "Native dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("native busy dialog blocks Escape, close and backdrop", async ({
  page,
}) => {
  await page.goto(fixture);
  await page.getByRole("button", { name: "Open busy dialog" }).click();
  const dialog = page.getByRole("dialog", { name: "Native dialog" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-busy", "true");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
});

test("native confirmation cancels and confirms a single action", async ({
  page,
}) => {
  await page.goto(fixture);
  const opener = page.getByRole("button", { name: "Open confirmation" });
  const dialog = page.getByRole("dialog", { name: "Native confirmation" });
  await opener.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("Confirmed actions: 0", { exact: true }),
  ).toBeVisible();
  await expect(opener).toBeFocused();
  await opener.click();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("Confirmed actions: 1", { exact: true }),
  ).toBeVisible();
  await expect(opener).toBeFocused();
});

function waitForSystemResponse(page: Page, endpoint: "health" | "ready") {
  return page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/v1/${endpoint}` &&
      response.request().method() === "GET",
  );
}

async function verifySystemResponse(
  response: Response,
  status: "healthy" | "ready",
) {
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({
    success: true,
    message: expect.any(String),
    data: { status },
    requestId: expect.any(String),
  });
  const id = response.headers()["x-request-id"];
  expect(id).toBeTruthy();
  expect(body.requestId).toBe(id);
  expect(response.headers()["cache-control"]).toContain("no-store");
  return id;
}

test("actual backend health and readiness through frontend query hooks and dev proxy", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(fixture);
  const firstHealth = waitForSystemResponse(page, "health");
  const firstReady = waitForSystemResponse(page, "ready");
  await page.getByRole("button", { name: "Load live system status" }).click();
  const healthId = await verifySystemResponse(await firstHealth, "healthy");
  const readyId = await verifySystemResponse(await firstReady, "ready");
  expect(healthId).not.toBe(readyId);
  const health = page.getByRole("region", { name: "Live health" });
  const ready = page.getByRole("region", { name: "Live readiness" });
  await expect(health).toContainText("State: success");
  await expect(health).toContainText("Data: healthy");
  await expect(health).toContainText("HTTP: 200");
  await expect(health).toContainText(`Request ID: ${healthId}`);
  await expect(ready).toContainText("State: success");
  await expect(ready).toContainText("Data: ready");
  await expect(ready).toContainText("HTTP: 200");
  await expect(ready).toContainText(`Request ID: ${readyId}`);
  const nextHealth = waitForSystemResponse(page, "health");
  const nextReady = waitForSystemResponse(page, "ready");
  await page
    .getByRole("button", { name: "Refresh live system status" })
    .click();
  const nextHealthId = await verifySystemResponse(await nextHealth, "healthy");
  const nextReadyId = await verifySystemResponse(await nextReady, "ready");
  expect(new Set([healthId, readyId, nextHealthId, nextReadyId]).size).toBe(4);
  await expect(health).toContainText(`Request ID: ${nextHealthId}`);
  await expect(ready).toContainText(`Request ID: ${nextReadyId}`);
  expect(errors).toEqual([]);
});
