import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { requestIdMiddleware } from "../src/middleware/request-id.js";

const app = express();

app.use(requestIdMiddleware);

app.get("/test", (_req, res) => {
  res.status(200).json({
    requestId: res.locals.requestId,
  });
});

describe("Request ID middleware", () => {
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  it("generates a valid request ID", async () => {
    const response = await request(app).get("/test");

    expect(response.status).toBe(200);

    expect(response.headers["x-request-id"]).toMatch(uuidPattern);
  });

  it("returns matching header and body request IDs", async () => {
    const response = await request(app).get("/test");

    expect(response.body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("does not trust client-supplied request IDs", async () => {
    const response = await request(app)
      .get("/test")
      .set("X-Request-Id", "untrusted-client-id");

    expect(response.headers["x-request-id"]).not.toBe("untrusted-client-id");
  });

  it("generates unique IDs for separate requests", async () => {
    const first = await request(app).get("/test");
    const second = await request(app).get("/test");

    expect(first.body.requestId).not.toBe(second.body.requestId);
  });
});
