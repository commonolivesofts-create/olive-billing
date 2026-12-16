import request from "supertest";
import session from "express-session";
import type { SessionData } from "express-session";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findAuthUserByEmail: vi.fn(),
  findAuthUserById: vi.fn(),
  verifyPassword: vi.fn(),
  hashNewPassword: vi.fn(),
  replaceVerifiedPassword: vi.fn(),
  withTransaction: vi.fn(),
  insertAuthAudit: vi.fn(),
}));

vi.mock("../src/modules/auth/user.repository.js", () => ({
  findAuthUserByEmail: mocks.findAuthUserByEmail,
  findAuthUserById: mocks.findAuthUserById,
  toPublicAuthUser: (user: { id: string; name: string; email: string }) => ({
    id: user.id,
    name: user.name,
    email: user.email,
  }),
}));

vi.mock("../src/modules/auth/password.service.js", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("../src/modules/auth/password.service.js")
    >();

  return {
    ...original,
    verifyPassword: mocks.verifyPassword,
    hashNewPassword: mocks.hashNewPassword,
  };
});

vi.mock("../src/modules/auth/password-revocation.js", () => ({
  replaceVerifiedPassword: mocks.replaceVerifiedPassword,
}));

vi.mock("../src/database/transaction.js", () => ({
  withTransaction: mocks.withTransaction,
}));

vi.mock("../src/modules/audit/audit.repository.js", () => ({
  insertAuthAudit: mocks.insertAuthAudit,
}));

// Rate-limit behavior is tested separately.
// Disable it here so HTTP contract tests remain independent.
vi.mock("../src/modules/auth/auth-rate-limit.js", () => ({
  authLoginRateLimiter: (_req: unknown, _res: unknown, next: () => void) =>
    next(),
}));

type TestSessionStore = session.Store & {
  clear(): void;
  revokeUser(userId: string): void;
  count(): number;
  snapshot(): Map<string, SessionData>;
  restore(snapshot: Map<string, SessionData>): void;
  destroyInTransaction(
    connection: unknown,
    sessionId: string,
    userId: string,
  ): Promise<void>;
};

const memoryStore = vi.hoisted(() => ({
  current: null as TestSessionStore | null,
}));

vi.mock("../src/modules/auth/auth-session.js", async () => {
  const { default: expressSession } = await import("express-session");

  const store = new (class extends expressSession.Store {
    private readonly rows = new Map<string, SessionData>();

    async reserve(sid: string, data: SessionData): Promise<void> {
      if (this.rows.has(sid)) {
        throw new Error("Duplicate session");
      }

      this.rows.set(sid, structuredClone(data));
    }

    get(
      sid: string,
      callback: (error: unknown, data?: SessionData | null) => void,
    ): void {
      const data = this.rows.get(sid);
      callback(null, data ? structuredClone(data) : null);
    }

    set(
      sid: string,
      data: SessionData,
      callback?: (error?: unknown) => void,
    ): void {
      if (!this.rows.has(sid)) {
        callback?.(new Error("Session persistence failed"));
        return;
      }

      this.rows.set(sid, structuredClone(data));
      callback?.();
    }

    touch(
      _sid: string,
      _data: SessionData,
      callback?: (error?: unknown) => void,
    ): void {
      callback?.();
    }

    destroy(sid: string, callback?: (error?: unknown) => void): void {
      this.rows.delete(sid);
      callback?.();
    }

    clear(): void {
      this.rows.clear();
    }

    revokeUser(userId: string): void {
      for (const [sid, data] of this.rows) {
        if (data.userId === userId) {
          this.rows.delete(sid);
        }
      }
    }

    count(): number {
      return this.rows.size;
    }

    snapshot(): Map<string, SessionData> {
      return structuredClone(this.rows);
    }

    restore(snapshot: Map<string, SessionData>): void {
      this.rows.clear();

      for (const [sid, data] of snapshot) {
        this.rows.set(sid, structuredClone(data));
      }
    }

    async destroyInTransaction(
      _connection: unknown,
      sessionId: string,
      userId: string,
    ): Promise<void> {
      const stored = this.rows.get(sessionId);

      if (!stored || stored.userId !== userId) {
        throw new Error("Session no longer valid");
      }

      this.rows.delete(sessionId);
    }
  })();

  memoryStore.current = store;

  return {
    authSessionStore: store,
    authSessionMiddleware: expressSession({
      name: "olive.sid",
      secret: "synthetic-test-secret-not-for-deployment",
      store,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 60 * 1000,
      },
    }),
  };
});

import app from "../src/app.js";

const user = {
  id: "1",
  name: "Test User",
  email: "test@example.com",
  passwordHash: "stored-hash",
  isActive: true,
};

const credentials = {
  email: user.email,
  password: "Valid test password 2026!",
};

beforeEach(() => {
  vi.resetAllMocks();
  memoryStore.current!.clear();

  mocks.findAuthUserByEmail.mockResolvedValue(user);
  mocks.findAuthUserById.mockResolvedValue(user);
  mocks.verifyPassword.mockResolvedValue(true);
  mocks.hashNewPassword.mockResolvedValue("replacement-hash");

  mocks.replaceVerifiedPassword.mockImplementation(async () => {
    memoryStore.current!.revokeUser(user.id);
  });

  mocks.insertAuthAudit.mockResolvedValue(undefined);

  mocks.withTransaction.mockImplementation(
    async (callback: (connection: unknown) => Promise<unknown>) => {
      const snapshot = memoryStore.current!.snapshot();

      try {
        return await callback({});
      } catch (error) {
        memoryStore.current!.restore(snapshot);
        throw error;
      }
    },
  );
});

async function authenticate() {
  const agent = request.agent(app);

  const bootstrap = await agent.get("/api/v1/auth/csrf-token").expect(200);

  const initialToken = bootstrap.body.data.csrfToken as string;

  const login = await agent
    .post("/api/v1/auth/login")
    .set("X-CSRF-Token", initialToken)
    .send(credentials)
    .expect(200);

  const refreshed = await agent.get("/api/v1/auth/csrf-token").expect(200);

  return {
    agent,
    login,
    initialToken,
    csrfToken: refreshed.body.data.csrfToken as string,
  };
}

describe("Authentication HTTP contract", () => {
  it("rejects login without a CSRF token", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send(credentials);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
    expect(mocks.findAuthUserByEmail).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated access to /me", async () => {
    const response = await request(app).get("/api/v1/auth/me");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects unauthenticated logout", async () => {
    const response = await request(app).post("/api/v1/auth/logout");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects unauthenticated password changes", async () => {
    const response = await request(app)
      .post("/api/v1/auth/change-password")
      .send({
        currentPassword: "Old test password 2026!",
        newPassword: "New test password 2026!",
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
    expect(mocks.replaceVerifiedPassword).not.toHaveBeenCalled();
  });

  it("preserves the standard error response envelope", async () => {
    const response = await request(app).get("/api/v1/auth/me");

    expect(response.body).toEqual({
      success: false,
      message: expect.any(String),
      data: null,
      error: {
        code: "UNAUTHENTICATED",
        details: [],
      },
      requestId: response.headers["x-request-id"],
    });
  });

  it("bootstraps a CSRF token and session cookie", async () => {
    const agent = request.agent(app);

    const response = await agent.get("/api/v1/auth/csrf-token").expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.csrfToken).toMatch(/^[a-f0-9]{64}$/);
    expect(response.headers["set-cookie"]).toBeDefined();
    expect(memoryStore.current!.count()).toBe(1);
  });

  it("logs in, rotates CSRF, and retrieves the current user", async () => {
    const { agent, login, initialToken, csrfToken } = await authenticate();

    expect(login.body.data.user).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
    });

    expect(csrfToken).not.toBe(initialToken);

    const response = await agent.get("/api/v1/auth/me").expect(200);

    expect(response.body.data.user.email).toBe(user.email);

    expect(mocks.insertAuthAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "LOGIN_SUCCEEDED",
        actorUserId: user.id,
      }),
    );
  });

  it("rejects the previous CSRF token after login", async () => {
    const { agent, initialToken } = await authenticate();

    const response = await agent
      .post("/api/v1/auth/logout")
      .set("X-CSRF-Token", initialToken);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
  });

  it("logs out and invalidates the authenticated session", async () => {
    const { agent, csrfToken } = await authenticate();

    const response = await agent
      .post("/api/v1/auth/logout")
      .set("X-CSRF-Token", csrfToken);

    expect(response.status).toBe(200);
    expect(memoryStore.current!.count()).toBe(0);

    expect(mocks.insertAuthAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "LOGOUT",
        actorUserId: user.id,
      }),
    );

    await agent.get("/api/v1/auth/me").expect(401);
  });

  it("changes password and revokes the authenticated session", async () => {
    const { agent, csrfToken } = await authenticate();

    const response = await agent
      .post("/api/v1/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({
        currentPassword: credentials.password,
        newPassword: "A different secure password 2026!",
      });

    expect(response.status).toBe(200);
    expect(mocks.replaceVerifiedPassword).toHaveBeenCalledTimes(1);
    expect(memoryStore.current!.count()).toBe(0);

    await agent.get("/api/v1/auth/me").expect(401);
  });

  it("rejects incorrect login credentials", async () => {
    const agent = request.agent(app);

    const csrf = await agent.get("/api/v1/auth/csrf-token").expect(200);

    mocks.verifyPassword.mockResolvedValue(false);

    const response = await agent
      .post("/api/v1/auth/login")
      .set("X-CSRF-Token", csrf.body.data.csrfToken)
      .send(credentials);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");

    expect(mocks.insertAuthAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "LOGIN_FAILED",
      }),
    );
  });

  it("rejects inactive accounts", async () => {
    const agent = request.agent(app);

    const csrf = await agent.get("/api/v1/auth/csrf-token").expect(200);

    mocks.findAuthUserByEmail.mockResolvedValue({
      ...user,
      isActive: false,
    });

    const response = await agent
      .post("/api/v1/auth/login")
      .set("X-CSRF-Token", csrf.body.data.csrfToken)
      .send(credentials);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rejects missing CSRF on authenticated logout", async () => {
    const { agent } = await authenticate();

    const response = await agent.post("/api/v1/auth/logout");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
  });

  it("rejects incorrect current password", async () => {
    const { agent, csrfToken } = await authenticate();

    mocks.verifyPassword.mockResolvedValue(false);

    const response = await agent
      .post("/api/v1/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({
        currentPassword: "Incorrect password 2026!",
        newPassword: "Replacement password 2026!",
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(mocks.replaceVerifiedPassword).not.toHaveBeenCalled();
  });

  it("rejects invalid new passwords", async () => {
    const { agent, csrfToken } = await authenticate();

    const response = await agent
      .post("/api/v1/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({
        currentPassword: credentials.password,
        newPassword: "short",
      });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(mocks.replaceVerifiedPassword).not.toHaveBeenCalled();
  });

  it("revokes multiple sessions following password change", async () => {
    const first = await authenticate();
    const second = await authenticate();

    expect(memoryStore.current!.count()).toBe(2);

    await first.agent
      .post("/api/v1/auth/change-password")
      .set("X-CSRF-Token", first.csrfToken)
      .send({
        currentPassword: credentials.password,
        newPassword: "A new secure password 2026!",
      })
      .expect(200);

    expect(memoryStore.current!.count()).toBe(0);

    await first.agent.get("/api/v1/auth/me").expect(401);
    await second.agent.get("/api/v1/auth/me").expect(401);
  });

  it("does not retain a login session when success audit fails", async () => {
    const agent = request.agent(app);

    const csrf = await agent.get("/api/v1/auth/csrf-token").expect(200);

    mocks.insertAuthAudit.mockRejectedValueOnce(
      new Error("Synthetic audit persistence failure"),
    );

    const response = await agent
      .post("/api/v1/auth/login")
      .set("X-CSRF-Token", csrf.body.data.csrfToken)
      .send(credentials);

    expect(response.status).toBe(500);
    expect(memoryStore.current!.count()).toBe(0);

    await agent.get("/api/v1/auth/me").expect(401);
  });

  it("retains the authenticated session if logout audit fails", async () => {
    const { agent, csrfToken } = await authenticate();

    mocks.insertAuthAudit.mockRejectedValueOnce(
      new Error("Synthetic logout audit failure"),
    );

    const response = await agent
      .post("/api/v1/auth/logout")
      .set("X-CSRF-Token", csrfToken);

    expect(response.status).toBe(500);
    expect(memoryStore.current!.count()).toBe(1);

    await agent.get("/api/v1/auth/me").expect(200);
  });

  it("does not change the password if revocation transaction fails", async () => {
    const { agent, csrfToken } = await authenticate();

    mocks.replaceVerifiedPassword.mockRejectedValueOnce(
      new Error("Synthetic password transaction failure"),
    );

    const response = await agent
      .post("/api/v1/auth/change-password")
      .set("X-CSRF-Token", csrfToken)
      .send({
        currentPassword: credentials.password,
        newPassword: "Another secure password 2026!",
      });

    expect(response.status).toBe(500);
    expect(memoryStore.current!.count()).toBe(1);

    await agent.get("/api/v1/auth/me").expect(200);
  });

  it("atomically rolls back logout when audit persistence fails", async () => {
    const { agent, csrfToken } = await authenticate();

    expect(memoryStore.current!.count()).toBe(1);

    mocks.insertAuthAudit.mockRejectedValueOnce(
      new Error("Synthetic audit failure"),
    );

    const response = await agent
      .post("/api/v1/auth/logout")
      .set("X-CSRF-Token", csrfToken);

    expect(response.status).toBe(500);
    expect(memoryStore.current!.count()).toBe(1);

    await agent.get("/api/v1/auth/me").expect(200);
  });
});
