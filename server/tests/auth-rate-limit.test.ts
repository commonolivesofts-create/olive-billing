import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

async function createTestApp() {
  // Each test receives an independent rate limiter.
  vi.resetModules();

  // Import both modules AFTER resetModules().
  // They must share the same AppError class identity.
  const { authLoginRateLimiter } =
    await import("../src/modules/auth/auth-rate-limit.js");

  const { errorHandler } = await import("../src/middleware/error-handler.js");

  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", false);

  app.post("/test/login", authLoginRateLimiter, (req, res) => {
    if (req.header("X-Test-Success") === "true") {
      res.status(200).json({
        success: true,
      });
      return;
    }

    res.status(401).json({
      success: false,
    });
  });

  app.use(errorHandler);

  return app;
}

describe("Authentication login rate limiter", () => {
  it("permits ten failed attempts and blocks the eleventh", async () => {
    const app = await createTestApp();

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app).post("/test/login");

      expect(response.status).toBe(401);
    }

    const blocked = await request(app).post("/test/login");

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("does not count successful responses toward the limit", async () => {
    const app = await createTestApp();

    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const response = await request(app)
        .post("/test/login")
        .set("X-Test-Success", "true");

      expect(response.status).toBe(200);
    }

    // Successful requests must not consume
    // the ten-attempt failure allowance.
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app).post("/test/login");

      expect(response.status).toBe(401);
    }

    await request(app).post("/test/login").expect(429);
  });

  it("does not expose legacy rate-limit headers", async () => {
    const app = await createTestApp();

    const response = await request(app).post("/test/login");

    expect(response.status).toBe(401);

    expect(response.headers["x-ratelimit-limit"]).toBeUndefined();

    expect(response.headers["x-ratelimit-remaining"]).toBeUndefined();

    expect(response.headers["ratelimit"]).toBeDefined();
  });

  it("returns the standard application error envelope", async () => {
    const app = await createTestApp();

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await request(app).post("/test/login").expect(401);
    }

    const blocked = await request(app).post("/test/login").expect(429);

    expect(blocked.body.success).toBe(false);

    expect(blocked.body.error.code).toBe("RATE_LIMIT_EXCEEDED");

    expect(blocked.body.message).toBe(
      "Too many login attempts. Please try again later.",
    );
  });
});
