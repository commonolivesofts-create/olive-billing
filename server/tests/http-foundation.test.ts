import express from "express";
import request from "supertest";
import { z } from "zod";

import { describe, expect, it, vi } from "vitest";

vi.mock("../src/database/pool.js", () => ({
  pool: {
    getConnection: vi.fn(),
  },
}));

import app from "../src/app.js";

import { requestIdMiddleware } from "../src/middleware/request-id.js";

import { validateRequest } from "../src/middleware/validate-request.js";

import { errorHandler } from "../src/middleware/error-handler.js";

import { notFound } from "../src/middleware/not-found.js";

import { AppError } from "../src/utils/app-error.js";

import { ERROR_CODES } from "../src/constants/error-codes.js";

const testApp = express();

testApp.use(requestIdMiddleware);

testApp.use(
  express.json({
    limit: "100kb",
    strict: true,
  }),
);

const validationSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(100),
      quantity: z.number().int().positive(),
    })
    .strict(),
});

testApp.post("/validate", validateRequest(validationSchema), (_req, res) => {
  res.status(200).json(res.locals.validated);
});

testApp.get("/forbidden", (_req, _res, next) => {
  next(new AppError(403, ERROR_CODES.FORBIDDEN, "Access denied"));
});

testApp.get("/internal-error", () => {
  throw new Error("Internal database diagnostic");
});

testApp.get("/unavailable", (_req, _res, next) => {
  next(
    new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "Internal dependency diagnostic",
    ),
  );
});

testApp.use(notFound);
testApp.use(errorHandler);

describe("Request validation", () => {
  it("accepts valid input and returns normalized values", async () => {
    const response = await request(testApp).post("/validate").send({
      name: "  Test Customer  ",
      quantity: 2,
    });

    expect(response.status).toBe(200);

    expect(response.body.body).toEqual({
      name: "Test Customer",
      quantity: 2,
    });
  });

  it("rejects invalid input with field-level errors", async () => {
    const response = await request(testApp).post("/validate").send({
      name: "",
      quantity: -1,
    });

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    expect(response.body.data).toBeNull();

    expect(response.body.error.code).toBe("VALIDATION_ERROR");

    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "name",
          message: expect.any(String),
        }),
        expect.objectContaining({
          field: "quantity",
          message: expect.any(String),
        }),
      ]),
    );

    expect(response.body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("rejects unexpected input fields", async () => {
    const response = await request(testApp).post("/validate").send({
      name: "Test Customer",
      quantity: 1,
      unexpectedField: true,
    });

    expect(response.status).toBe(422);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("Centralized error handling", () => {
  it("rejects malformed JSON with HTTP 400", async () => {
    const response = await request(testApp)
      .post("/validate")
      .set("Content-Type", "application/json")
      .send('{"name":');

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects oversized JSON with HTTP 413", async () => {
    const response = await request(testApp)
      .post("/validate")
      .send({
        name: "x".repeat(103000),
        quantity: 1,
      });

    expect(response.status).toBe(413);

    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects unsupported JSON charset with HTTP 415", async () => {
    const response = await request(testApp)
      .post("/validate")
      .set("Content-Type", "application/json; charset=iso-8859-1")
      .send("{}");

    expect(response.status).toBe(415);

    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("returns the standard HTTP 404 response", async () => {
    const response = await request(testApp).get("/unknown-route");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.data).toBeNull();

    expect(response.body.error.code).toBe("NOT_FOUND");

    expect(response.body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("preserves approved application errors", async () => {
    const response = await request(testApp).get("/forbidden");

    expect(response.status).toBe(403);

    expect(response.body.error.code).toBe("FORBIDDEN");

    expect(response.body.message).toBe("Access denied");
  });

  it("sanitizes unexpected internal errors", async () => {
    const response = await request(testApp).get("/internal-error");

    expect(response.status).toBe(500);

    expect(response.body.error.code).toBe("INTERNAL_ERROR");

    expect(response.body.message).toBe("An unexpected error occurred.");

    expect(response.text).not.toContain("Internal database diagnostic");

    expect(response.body).not.toHaveProperty("stack");
  });

  it("sanitizes unavailable service errors", async () => {
    const response = await request(testApp).get("/unavailable");

    expect(response.status).toBe(503);

    expect(response.body.error.code).toBe("SERVICE_UNAVAILABLE");

    expect(response.text).not.toContain("Internal dependency diagnostic");
  });
});

describe("Application HTTP security", () => {
  it("enforces security headers and the API rate limit", async () => {
    const first = await request(app).get("/api/v1/health");

    expect(first.status).toBe(200);

    expect(first.headers["x-powered-by"]).toBeUndefined();

    expect(first.headers["x-content-type-options"]).toBe("nosniff");

    expect(first.headers["x-frame-options"]).toBe("SAMEORIGIN");

    expect(first.headers["content-security-policy"]).toBeDefined();

    expect(first.headers["referrer-policy"]).toBe("no-referrer");

    expect(first.headers["ratelimit"]).toBeDefined();

    expect(first.headers["ratelimit-policy"]).toBeDefined();

    expect(first.headers["strict-transport-security"]).toBeUndefined();

    // The first request has already consumed one
    // of the 300 permitted requests.
    for (let offset = 0; offset < 299; offset += 20) {
      const count = Math.min(20, 299 - offset);

      const responses = await Promise.all(
        Array.from({ length: count }, () => request(app).get("/api/v1/health")),
      );

      for (const response of responses) {
        expect(response.status).toBe(200);
      }
    }

    const blocked = await request(app).get("/api/v1/health");

    expect(blocked.status).toBe(429);

    expect(blocked.body.error.code).toBe("RATE_LIMIT_EXCEEDED");

    expect(blocked.headers["retry-after"]).toBeDefined();

    expect(blocked.body.requestId).toBe(blocked.headers["x-request-id"]);
  }, 60000);
});
