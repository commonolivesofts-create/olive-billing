import { expect, type Page } from "@playwright/test";

const env =
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env ?? {};

export const liveTestEmail = env.LIVE_TEST_EMAIL ?? "";
export const liveTestPassword = env.LIVE_TEST_PASSWORD ?? "";

export function hasLiveCredentials(): boolean {
  return liveTestEmail.length > 0 && liveTestPassword.length > 0;
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function signInLive(
  page: Page,
  email = liveTestEmail,
  password = liveTestPassword,
) {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel(/^Password\s*\*?$/).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeVisible();
}
