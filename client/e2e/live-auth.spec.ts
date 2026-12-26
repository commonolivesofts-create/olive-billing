import { request as playwrightRequest, expect, test } from "@playwright/test";

import {
  hasLiveCredentials,
  liveTestEmail,
  liveTestPassword,
  signInLive,
} from "./fixtures/live";

test.skip(
  !hasLiveCredentials(),
  "Set LIVE_TEST_EMAIL and LIVE_TEST_PASSWORD to run live authentication checks.",
);

test("anonymous users are redirected; login, session restore, and logout use the real backend", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByLabel("Email address").fill(liveTestEmail);
  await page.getByLabel(/^Password\s*\*?$/).fill(liveTestPassword);

  const loginResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/auth/login" &&
      response.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await loginResponse).status()).toBe(200);

  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();

  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Settings", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Company Profile" }),
  ).toBeVisible();

  const logoutResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/auth/logout" &&
      response.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await logoutResponse).status()).toBe(200);
  await expect(page).toHaveURL(/\/login(?:\?|$)/);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

test("invalid credentials are rejected by the real backend", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(liveTestEmail);
  await page.getByLabel(/^Password\s*\*?$/).fill(`${liveTestPassword}-wrong`);

  const loginResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/auth/login" &&
      response.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await loginResponse).status()).toBe(401);

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

const env =
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env ?? {};

const changeEmail = env.LIVE_CHANGE_EMAIL ?? "";
const changePassword = env.LIVE_CHANGE_PASSWORD ?? "";

async function restorePasswordViaApi(
  email: string,
  candidates: readonly string[],
  original: string,
): Promise<boolean> {
  const context = await playwrightRequest.newContext({
    baseURL: "http://localhost:4176",
    extraHTTPHeaders: { Origin: "http://localhost:4176" },
  });

  try {
    for (const candidate of candidates) {
      const csrfResponse = await context.get("/api/v1/auth/csrf-token");

      if (!csrfResponse.ok()) {
        continue;
      }

      const csrf = (await csrfResponse.json()).data.csrfToken as string;
      const login = await context.post("/api/v1/auth/login", {
        headers: { "X-CSRF-Token": csrf },
        data: { email, password: candidate },
      });

      if (!login.ok()) {
        continue;
      }

      const nextCsrfResponse = await context.get("/api/v1/auth/csrf-token");
      const nextCsrf = (await nextCsrfResponse.json()).data.csrfToken as string;
      const changed = await context.post("/api/v1/auth/change-password", {
        headers: { "X-CSRF-Token": nextCsrf },
        data: { currentPassword: candidate, newPassword: original },
      });

      if (changed.ok()) {
        return true;
      }
    }
  } finally {
    await context.dispose();
  }

  return false;
}

test("change password uses the real backend, revokes the session, and restores the password", async ({
  page,
}) => {
  test.skip(
    !changeEmail || !changePassword,
    "Set LIVE_CHANGE_EMAIL and LIVE_CHANGE_PASSWORD to run the live change-password check.",
  );

  const newPassword = `LiveChanged!${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}aA1!`;

  await signInLive(page, changeEmail, changePassword);

  try {
    await page.goto("/change-password");
    await expect(
      page.getByRole("heading", { name: "Change password", level: 1 }),
    ).toBeVisible();

    await page.getByLabel(/^Current password/i).fill(changePassword);
    await page.getByLabel(/^New password/i).fill(newPassword);
    await page.getByLabel(/^Confirm new password/i).fill(newPassword);

    const changeResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/v1/auth/change-password" &&
        response.request().method() === "POST",
    );

    await page.getByRole("button", { name: "Change password" }).click();
    expect((await changeResponse).status()).toBe(200);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);

    await page.getByLabel("Email address").fill(changeEmail);
    await page.getByLabel(/^Password\s*\*?$/).fill(changePassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);

    await page.getByLabel(/^Password\s*\*?$/).fill(newPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeVisible();

    await page.goto("/change-password");
    await page.getByLabel(/^Current password/i).fill(newPassword);
    await page.getByLabel(/^New password/i).fill(changePassword);
    await page.getByLabel(/^Confirm new password/i).fill(changePassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);

    await signInLive(page, changeEmail, changePassword);
  } catch (error) {
    await restorePasswordViaApi(
      changeEmail,
      [newPassword, changePassword],
      changePassword,
    );
    throw error;
  }
});
