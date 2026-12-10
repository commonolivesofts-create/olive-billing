import { afterEach, describe, expect, it, vi } from "vitest";

import {
  changePassword,
  getAuthCsrfToken,
  getCurrentUser,
  login,
  logout,
} from "../api/auth";

import {
  authEmptyDataSchema,
  authUserDataSchema,
  changePasswordRequestSchema,
  csrfTokenSchema,
  loginRequestSchema,
  newPasswordSchema,
} from "../api/auth.schemas";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";

const user = {
  id: "1",
  name: "Test User",
  email: "admin@example.com",
};

const requestId = "00000000-0000-4000-8000-000000000001";

function mockSuccess(data: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        message: "Success",
        data,
        requestId,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": requestId,
          "Cache-Control": "no-store",
        },
      },
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  clearCsrfToken();
  vi.unstubAllGlobals();
});

describe("Authentication contract schemas", () => {
  it("accepts the approved user response", () => {
    expect(authUserDataSchema.parse({ user })).toEqual({
      user,
    });
  });

  it("rejects a numeric user identifier", () => {
    expect(
      authUserDataSchema.safeParse({
        user: { ...user, id: 1 },
      }).success,
    ).toBe(false);
  });

  it("rejects a missing user", () => {
    expect(authUserDataSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a valid CSRF token", () => {
    expect(
      csrfTokenSchema.safeParse({
        csrfToken: "test-csrf-token",
      }).success,
    ).toBe(true);
  });

  it.each(["", "   "])("rejects an empty or blank CSRF token", (csrfToken) => {
    expect(csrfTokenSchema.safeParse({ csrfToken }).success).toBe(false);
  });

  it("accepts an empty success data object", () => {
    expect(authEmptyDataSchema.parse({})).toEqual({});
  });

  it("rejects unexpected fields in empty success data", () => {
    expect(authEmptyDataSchema.safeParse({ unexpected: true }).success).toBe(
      false,
    );
  });

  it("preserves login password spaces", () => {
    const credentials = {
      email: user.email,
      password: "  Test password!  ",
    };

    expect(loginRequestSchema.parse(credentials)).toEqual(credentials);
  });

  it("rejects an invalid login email", () => {
    expect(
      loginRequestSchema.safeParse({
        email: "invalid-email",
        password: "test-password",
      }).success,
    ).toBe(false);
  });

  it("rejects an empty login password", () => {
    expect(
      loginRequestSchema.safeParse({
        email: user.email,
        password: "",
      }).success,
    ).toBe(false);
  });

  it.each([15, 128])("accepts a new password of %i characters", (length) => {
    expect(newPasswordSchema.safeParse("a".repeat(length)).success).toBe(true);
  });

  it.each([14, 129])("rejects a new password of %i characters", (length) => {
    expect(newPasswordSchema.safeParse("a".repeat(length)).success).toBe(false);
  });
  it("counts Unicode passwords by code points instead of UTF-16 code units", () => {
    const fifteenCodePoints = "😀".repeat(15);
    const fourteenCodePoints = "😀".repeat(14);
    const oneHundredTwentyEightCodePoints = "😀".repeat(128);
    const oneHundredTwentyNineCodePoints = "😀".repeat(129);

    expect(newPasswordSchema.safeParse(fifteenCodePoints).success).toBe(true);
    expect(newPasswordSchema.safeParse(fourteenCodePoints).success).toBe(false);
    expect(
      newPasswordSchema.safeParse(oneHundredTwentyEightCodePoints).success,
    ).toBe(true);
    expect(
      newPasswordSchema.safeParse(oneHundredTwentyNineCodePoints).success,
    ).toBe(false);
  });

  it("enforces Unicode code-point limits for login and current passwords", () => {
    expect(
      loginRequestSchema.safeParse({
        email: "user@example.com",
        password: "😀".repeat(128),
      }).success,
    ).toBe(true);

    expect(
      loginRequestSchema.safeParse({
        email: "user@example.com",
        password: "😀".repeat(129),
      }).success,
    ).toBe(false);

    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: "😀".repeat(128),
        newPassword: "New password @123!",
      }).success,
    ).toBe(true);

    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: "😀".repeat(129),
        newPassword: "New password @123!",
      }).success,
    ).toBe(false);
  });

  it("preserves spaces and special characters", () => {
    const credentials = {
      currentPassword: "  Current password!  ",
      newPassword: "  New password @123!  ",
    };

    expect(changePasswordRequestSchema.parse(credentials)).toEqual(credentials);
  });

  it("rejects a missing current password", () => {
    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: "",
        newPassword: "New test password!",
      }).success,
    ).toBe(false);
  });
});

describe("Authentication API functions", () => {
  it("requests the CSRF token using GET", async () => {
    const fetchMock = mockSuccess({
      csrfToken: "test-csrf-token",
    });

    const result = await getAuthCsrfToken();

    expect(result.status).toBe(200);
    expect(result.data.csrfToken).toBe("test-csrf-token");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/csrf-token",
      expect.objectContaining({
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      }),
    );
  });

  it("submits login credentials with the CSRF header", async () => {
    setCsrfToken("test-csrf-token");

    const fetchMock = mockSuccess({ user });

    const credentials = {
      email: user.email,
      password: "  Test password!  ",
    };

    const result = await login(credentials);

    expect(result.data).toEqual({ user });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(credentials),
        credentials: "same-origin",
      }),
    );

    const options = fetchMock.mock.calls[0][1] as RequestInit;

    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe(
      "test-csrf-token",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retrieves the authenticated user", async () => {
    const fetchMock = mockSuccess({ user });

    const result = await getCurrentUser();

    expect(result.data).toEqual({ user });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/me",
      expect.objectContaining({
        method: "GET",
      }),
    );
  });

  it("submits logout without a request body", async () => {
    setCsrfToken("test-csrf-token");

    const fetchMock = mockSuccess({});

    const result = await logout();

    expect(result.status).toBe(200);
    expect(result.data).toEqual({});

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/logout",
      expect.objectContaining({
        method: "POST",
        body: undefined,
      }),
    );

    const options = fetchMock.mock.calls[0][1] as RequestInit;

    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe(
      "test-csrf-token",
    );
  });

  it("submits password change with the CSRF header", async () => {
    setCsrfToken("test-csrf-token");

    const fetchMock = mockSuccess({});

    const credentials = {
      currentPassword: "  Current password!  ",
      newPassword: "  New password @123!  ",
    };

    const result = await changePassword(credentials);

    expect(result.status).toBe(200);
    expect(result.data).toEqual({});

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/change-password",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(credentials),
      }),
    );

    const options = fetchMock.mock.calls[0][1] as RequestInit;

    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe(
      "test-csrf-token",
    );
  });

  it("rejects an invalid authenticated user response", async () => {
    mockSuccess({
      user: { ...user, id: 1 },
    });

    await expect(getCurrentUser()).rejects.toMatchObject({
      kind: "invalid-response",
      code: "INVALID_RESPONSE",
    });
  });

  it("rejects an invalid logout response", async () => {
    setCsrfToken("test-csrf-token");

    mockSuccess(null);

    await expect(logout()).rejects.toMatchObject({
      kind: "invalid-response",
      code: "INVALID_RESPONSE",
    });
  });

  it("does not automatically replay a failed login", async () => {
    setCsrfToken("test-csrf-token");

    const fetchMock = vi
      .fn()
      .mockRejectedValue(new TypeError("Network failure"));

    vi.stubGlobal("fetch", fetchMock);

    await expect(
      login({
        email: user.email,
        password: "Test password!",
      }),
    ).rejects.toMatchObject({
      kind: "network",
      code: "NETWORK_ERROR",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
