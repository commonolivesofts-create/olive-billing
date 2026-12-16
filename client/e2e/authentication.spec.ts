import { expect, test, type Page } from "@playwright/test";

import {
  fixtureUser,
  fixturePassword,
  fixtureNewPassword,
  mockAuthentication,
} from "./fixtures/auth";

async function expectLogin(page: Page) {
  await expect(page).toHaveURL(/\/login$/);

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
}

async function expectDashboard(page: Page) {
  await expect(
    page.getByRole("heading", {
      name: "Dashboard",
      level: 1,
    }),
  ).toBeVisible();
}

async function signIn(page: Page, password = fixturePassword) {
  await page.getByLabel("Email address").fill(fixtureUser.email);

  await page.getByLabel(/^Password\s*\*?$/).fill(password);

  await page
    .getByRole("button", {
      name: "Sign in",
      exact: true,
    })
    .click();
}

test("protects the dashboard from anonymous access", async ({ page }) => {
  await mockAuthentication(page, false);

  await page.goto("/");
  await expectLogin(page);

  await expect(
    page.getByRole("heading", {
      name: "Dashboard",
    }),
  ).toHaveCount(0);
});

test("protects the change-password route", async ({ page }) => {
  await mockAuthentication(page, false);

  await page.goto("/change-password");
  await expectLogin(page);
});

test("redirects authenticated users away from login", async ({ page }) => {
  await mockAuthentication(page);

  await page.goto("/login");
  await expectDashboard(page);
  await expect(page).toHaveURL(/\/$/);
});

test("validates required login fields", async ({ page }) => {
  const fixture = await mockAuthentication(page, false);

  await page.goto("/login");
  await expectLogin(page);

  await page
    .getByRole("button", {
      name: "Sign in",
      exact: true,
    })
    .click();

  await expect(
    page.getByText("Enter a valid email address.", {
      exact: true,
    }),
  ).toBeVisible();

  await expect(
    page.getByText("Enter your password.", {
      exact: true,
    }),
  ).toBeVisible();

  await expect(page.getByLabel("Email address")).toBeFocused();

  expect(
    fixture.calls.filter((call) => call === "POST /api/v1/auth/login"),
  ).toHaveLength(0);
});

test("supports password visibility without submitting", async ({ page }) => {
  const fixture = await mockAuthentication(page, false);

  await page.goto("/login");
  await expectLogin(page);

  const password = page.getByLabel(/^Password\s*\*?$/);

  await expect(password).toBeVisible();
  await expect(password).toBeEditable();
  await expect(password).toHaveAccessibleName("Password");

  await password.fill(fixturePassword);

  await expect(password).toHaveAttribute("type", "password");

  await page
    .getByRole("button", {
      name: "Show password",
      exact: true,
    })
    .click();

  await expect(password).toHaveAttribute("type", "text");

  await page
    .getByRole("button", {
      name: "Hide password",
      exact: true,
    })
    .click();

  await expect(password).toHaveAttribute("type", "password");

  expect(
    fixture.calls.filter((call) => call === "POST /api/v1/auth/login"),
  ).toHaveLength(0);
});

test("signs in and restores the session after reload", async ({ page }) => {
  const fixture = await mockAuthentication(page, false);

  await page.goto("/login");
  await expectLogin(page);

  await signIn(page);
  await expectDashboard(page);

  await expect(
    page.getByRole("banner").getByText(fixtureUser.name, { exact: true }),
  ).toBeVisible();

  await page.reload();
  await expectDashboard(page);

  expect(
    fixture.calls.filter((call) => call === "POST /api/v1/auth/login"),
  ).toHaveLength(1);
});

test("handles invalid credentials safely", async ({ page }) => {
  const fixture = await mockAuthentication(page, false);

  await page.goto("/login");
  await expectLogin(page);

  await signIn(page, "Incorrect fixture password");

  await expect(page.getByRole("alert")).toBeVisible();

  await expectLogin(page);

  await expect(page.getByLabel(/^Password\s*\*?$/)).toHaveValue("");

  await expect(page.getByText("Fixture request failed")).toHaveCount(0);

  expect(
    fixture.calls.filter((call) => call === "POST /api/v1/auth/login"),
  ).toHaveLength(1);
});

test("signs out and blocks subsequent protected access", async ({ page }) => {
  const fixture = await mockAuthentication(page);

  await page.goto("/");
  await expectDashboard(page);

  await page
    .getByRole("button", {
      name: "Sign out",
      exact: true,
    })
    .click();

  await expectLogin(page);

  await page.goto("/");
  await expectLogin(page);

  expect(
    fixture.calls.filter((call) => call === "POST /api/v1/auth/logout"),
  ).toHaveLength(1);
});

test("rejects mismatched new passwords", async ({ page }) => {
  const fixture = await mockAuthentication(page);

  await page.goto("/change-password");

  await page.getByLabel(/^Current password\s*\*?$/).fill(fixturePassword);

  await page.getByLabel(/^New password\s*\*?$/).fill(fixtureNewPassword);

  await page
    .getByLabel(/^Confirm new password\s*\*?$/)
    .fill("Different fixture password");

  await page
    .getByRole("button", {
      name: "Change password",
      exact: true,
    })
    .click();

  await expect(page.getByText("Passwords do not match.")).toBeVisible();

  expect(
    fixture.calls.filter(
      (call) => call === "POST /api/v1/auth/change-password",
    ),
  ).toHaveLength(0);
});

test("maps rejected current-password errors safely", async ({ page }) => {
  await mockAuthentication(page);

  await page.goto("/change-password");

  await page
    .getByLabel(/^Current password\s*\*?$/)
    .fill("Incorrect fixture password");

  await page.getByLabel(/^New password\s*\*?$/).fill(fixtureNewPassword);

  await page
    .getByLabel(/^Confirm new password\s*\*?$/)
    .fill(fixtureNewPassword);

  await page
    .getByRole("button", {
      name: "Change password",
      exact: true,
    })
    .click();

  await expect(page.getByText("Check your current password.")).toBeVisible();

  await expect(page.getByText("Fixture password rejected")).toHaveCount(0);

  await expect(page).toHaveURL(/\/change-password$/);
});

test("changes password and requires fresh authentication", async ({ page }) => {
  const fixture = await mockAuthentication(page);

  await page.goto("/");
  await expectDashboard(page);

  await page
    .getByRole("link", {
      name: "Change password",
      exact: true,
    })
    .click();

  await page.getByLabel(/^Current password\s*\*?$/).fill(fixturePassword);

  await page.getByLabel(/^New password\s*\*?$/).fill(fixtureNewPassword);

  await page
    .getByLabel(/^Confirm new password\s*\*?$/)
    .fill(fixtureNewPassword);

  await page
    .getByRole("button", {
      name: "Change password",
      exact: true,
    })
    .click();

  await expectLogin(page);

  await signIn(page, fixtureNewPassword);
  await expectDashboard(page);

  expect(
    fixture.calls.filter(
      (call) => call === "POST /api/v1/auth/change-password",
    ),
  ).toHaveLength(1);
});

test("recovers from temporary service unavailability", async ({ page }) => {
  const fixture = await mockAuthentication(page);

  fixture.setUnavailable(true);

  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "Connection unavailable",
    }),
  ).toBeVisible();

  await expect(
    page.getByRole("heading", {
      name: "Dashboard",
    }),
  ).toHaveCount(0);

  fixture.setUnavailable(false);

  await page
    .getByRole("button", {
      name: "Retry connection",
    })
    .click();

  await expectDashboard(page);
});

test("detects session expiry when connectivity returns", async ({ page }) => {
  const fixture = await mockAuthentication(page);

  await page.goto("/");
  await expectDashboard(page);

  fixture.expireSession();

  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
  });

  await expectLogin(page);
});

for (const width of [320, 768, 1024, 1440]) {
  test(`authentication screens fit a ${width}px viewport`, async ({ page }) => {
    await mockAuthentication(page, false);

    await page.setViewportSize({
      width,
      height: 900,
    });

    await page.goto("/login");
    await expectLogin(page);

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    await signIn(page);
    await expectDashboard(page);

    await page.goto("/change-password");

    await expect(
      page.getByRole("heading", {
        name: "Change password",
        exact: true,
      }),
    ).toBeVisible();

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}
