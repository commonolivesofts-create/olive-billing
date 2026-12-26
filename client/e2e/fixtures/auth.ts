import type { Page } from "@playwright/test";

export const fixtureUser = {
  id: "1",
  name: "Test User",
  email: "admin@example.com",
};

export const fixturePassword = "Fixture password 123!";

export const fixtureNewPassword = "Updated password 456!";

export async function mockAuthentication(
  page: Page,
  initiallyAuthenticated = true,
) {
  let authenticated = initiallyAuthenticated;
  let password = fixturePassword;
  let token = "fixture-csrf-1";
  let generation = 1;
  let unavailable = false;

  const calls: string[] = [];

  function rotateToken() {
    generation += 1;
    token = `fixture-csrf-${generation}`;
  }

  await page.route("**/api/v1/auth/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();

    calls.push(`${method} ${path}`);

    const requestId = "00000000-0000-4000-8000-000000000001";

    const headers = {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    };

    function success(data: unknown) {
      return route.fulfill({
        status: 200,
        headers,
        json: {
          success: true,
          message: "OK",
          data,
          requestId,
        },
      });
    }

    function failure(
      status: number,
      code: string,
      details: Array<{
        field: string;
        message: string;
      }> = [],
    ) {
      return route.fulfill({
        status,
        headers,
        json: {
          success: false,
          message: "Fixture request failed",
          data: null,
          error: { code, details },
          requestId,
        },
      });
    }

    if (unavailable) {
      return failure(503, "SERVICE_UNAVAILABLE");
    }

    if (method === "GET" && path.endsWith("/csrf-token")) {
      return success({ csrfToken: token });
    }

    if (method === "GET" && path.endsWith("/me")) {
      return authenticated
        ? success({ user: fixtureUser })
        : failure(401, "UNAUTHENTICATED");
    }

    if (method === "POST" && request.headers()["x-csrf-token"] !== token) {
      return failure(403, "CSRF_INVALID");
    }

    if (method === "POST" && path.endsWith("/login")) {
      const body = request.postDataJSON();

      if (body.email !== fixtureUser.email || body.password !== password) {
        return failure(401, "INVALID_CREDENTIALS");
      }

      authenticated = true;
      rotateToken();

      return success({ user: fixtureUser });
    }

    if (!authenticated) {
      return failure(401, "SESSION_EXPIRED");
    }

    if (method === "POST" && path.endsWith("/logout")) {
      authenticated = false;
      rotateToken();

      return success({});
    }

    if (method === "POST" && path.endsWith("/change-password")) {
      const body = request.postDataJSON();

      if (body.currentPassword !== password) {
        return failure(401, "INVALID_CREDENTIALS");
      }

      password = body.newPassword;
      authenticated = false;
      rotateToken();

      return success({});
    }

    return failure(404, "NOT_FOUND");
  });

  await page.route("**/api/v1/masters/**", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname;

    const requestId = "00000000-0000-4000-8000-000000000001";
    const headers = {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    };

    if (
      method === "GET" &&
      /\/masters\/(customers|services|tax-rates)$/.test(path)
    ) {
      const pageParam = Number(url.searchParams.get("page") ?? "1");
      const limitParam = Number(url.searchParams.get("limit") ?? "25");
      return route.fulfill({
        status: 200,
        headers,
        json: {
          success: true,
          message: "Master records retrieved.",
          data: [],
          meta: {
            pagination: {
              page: pageParam,
              limit: limitParam,
              totalRecords: 0,
              totalPages: 0,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
          requestId,
        },
      });
    }

    return route.fulfill({
      status: 404,
      headers,
      json: {
        success: false,
        message: "Not found",
        data: null,
        error: { code: "NOT_FOUND", details: [] },
        requestId,
      },
    });
  });

  return {
    calls,

    expireSession() {
      authenticated = false;
      rotateToken();
    },

    setUnavailable(value: boolean) {
      unavailable = value;
    },
  };
}
