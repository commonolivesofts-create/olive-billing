import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { PoolConnection } from "mysql2/promise";

import request from "supertest";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/database/pool.js", () => ({
  pool: {
    getConnection: vi.fn(),
  },
}));

import app from "../src/app.js";
import { pool } from "../src/database/pool.js";

import { checkDatabaseReadiness } from "../src/database/readiness.js";

const getConnection = vi.mocked(pool.getConnection);

const migrationFilename = "0001_schema_migrations.sql";

const migrationSql = readFileSync(
  new URL("../migrations/" + migrationFilename, import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

const checksum = createHash("sha256").update(migrationSql).digest("hex");

const validMigration = {
  version: "0001",
  filename: migrationFilename,
  checksum,
  status: "APPLIED",
};

const secondFilename = "0002_create_authentication_tables.sql";
const secondMigration = { version: "0002", filename: secondFilename, status: "APPLIED",
  checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + secondFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };
const thirdFilename = "0003_create_settings_tables.sql";
const thirdMigration = { version: "0003", filename: thirdFilename, status: "APPLIED",
  checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + thirdFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };
const fourthFilename = "0004_create_master_tables.sql";
const fourthMigration = { version: "0004", filename: fourthFilename, status: "APPLIED",
  checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + fourthFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };

const fifthFilename = "0005_create_invoice_tables.sql";
const fifthMigration = { version: "0005", filename: fifthFilename, status: "APPLIED",
  checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + fifthFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };
const sixthFilename = "0006_create_recurring_billing_tables.sql";
const sixthMigration = { version: "0006", filename: sixthFilename, status: "APPLIED",
  checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + sixthFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };
const seventhFilename = "0007_create_settlement_tables.sql";
const seventhMigration = { version: "0007", filename: seventhFilename, status: "APPLIED",
 checksum: createHash("sha256").update(readFileSync(new URL("../migrations/" + seventhFilename, import.meta.url), "utf8").replace(/\r\n/g, "\n")).digest("hex") };
function createConnection(rows: unknown[] = [validMigration, secondMigration, thirdMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration]) {
  return {
    execute: vi.fn().mockResolvedValue([rows, []]),
    release: vi.fn(),
    destroy: vi.fn(),
  };
}

function useConnection(connection: ReturnType<typeof createConnection>) {
  getConnection.mockResolvedValue(connection as unknown as PoolConnection);
}

beforeEach(() => {
  getConnection.mockReset();
});

describe("System APIs", () => {
  it("returns a healthy response without accessing the database", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      message: "Application is healthy",
      data: {
        status: "healthy",
      },
      requestId: response.headers["x-request-id"],
    });

    expect(response.headers["cache-control"]).toBe("no-store");

    expect(getConnection).not.toHaveBeenCalled();
  });

  it("returns ready when the required migration is applied", async () => {
    const connection = createConnection();

    useConnection(connection);

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      message: "Application is ready",
      data: {
        status: "ready",
      },
      requestId: response.headers["x-request-id"],
    });

    expect(response.headers["cache-control"]).toBe("no-store");

    expect(connection.release).toHaveBeenCalledTimes(1);

    expect(connection.destroy).not.toHaveBeenCalled();
  });

  it("returns 503 without exposing database errors", async () => {
    getConnection.mockRejectedValue(new Error("Internal database failure"));

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(503);

    expect(response.body).toEqual({
      success: false,
      message: "Application is not ready",
      data: null,
      error: {
        code: "SERVICE_UNAVAILABLE",
        details: [],
      },
      requestId: response.headers["x-request-id"],
    });

    expect(response.text).not.toContain("Internal database failure");

    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("keeps the health API available when readiness fails", async () => {
    getConnection.mockRejectedValue(new Error("Database unavailable"));

    const ready = await request(app).get("/api/v1/ready");

    const health = await request(app).get("/api/v1/health");

    expect(ready.status).toBe(503);
    expect(health.status).toBe(200);

    expect(getConnection).toHaveBeenCalledTimes(1);
  });

  it("returns 503 when the required migration is missing", async () => {
    useConnection(createConnection([]));

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(503);
  });

  it("returns 503 when the migration checksum is incorrect", async () => {
    useConnection(
      createConnection([
        {
          ...validMigration,
          checksum: "0".repeat(64),
        }, secondMigration, thirdMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration,
      ]),
    );

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(503);
  });

  it("returns 503 when the migration is pending", async () => {
    useConnection(
      createConnection([
        {
          ...validMigration,
          status: "PENDING",
        }, secondMigration, thirdMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration,
      ]),
    );

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(503);
  });

  it("discards the connection when the database query fails", async () => {
    const connection = createConnection();

    connection.execute.mockRejectedValue(new Error("Query failed"));

    useConnection(connection);

    const response = await request(app).get("/api/v1/ready");

    expect(response.status).toBe(503);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();
  });
});

describe("Database readiness timeout", () => {
  it("returns false when a query exceeds the deadline", async () => {
    vi.useFakeTimers();

    try {
      const connection = createConnection();

      connection.execute.mockImplementation(() => new Promise(() => {}));

      useConnection(connection);

      const result = checkDatabaseReadiness();

      await vi.advanceTimersByTimeAsync(3000);

      expect(await result).toBe(false);

      expect(connection.destroy).toHaveBeenCalledTimes(1);

      expect(connection.release).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("releases a connection acquired after the deadline", async () => {
    vi.useFakeTimers();

    try {
      const connection = createConnection();

      let resolveConnection!: (value: PoolConnection) => void;

      getConnection.mockImplementation(
        () =>
          new Promise<PoolConnection>((resolve) => {
            resolveConnection = resolve;
          }),
      );

      const result = checkDatabaseReadiness();

      await vi.advanceTimersByTimeAsync(3000);

      expect(await result).toBe(false);

      resolveConnection(connection as unknown as PoolConnection);

      await Promise.resolve();

      expect(connection.release).toHaveBeenCalledTimes(1);

      expect(connection.execute).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

it("rejects readiness when authentication migration is absent", async () => {
  useConnection(createConnection([validMigration, thirdMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration]));
  expect(await checkDatabaseReadiness()).toBe(false);
});
it("rejects readiness when settings migration is absent", async () => {
  useConnection(createConnection([validMigration, secondMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration]));
  expect(await checkDatabaseReadiness()).toBe(false);
});
it("rejects readiness when master migration is absent", async () => {
  useConnection(createConnection([validMigration, secondMigration, thirdMigration, fifthMigration, sixthMigration, seventhMigration]));
  expect(await checkDatabaseReadiness()).toBe(false);
});

it.each(["", "   ", "-- comment only"])("rejects incomplete migration file %j", content => {
  return expect(checkDatabaseReadiness(() => content)).resolves.toBe(false);
});
it("rejects missing migration file without acquiring a connection", async () => {
  expect(await checkDatabaseReadiness(() => { throw new Error("ENOENT"); })).toBe(false);
  expect(getConnection).not.toHaveBeenCalled();
});
it.each([{checksum: "bad"}, {status: "PENDING"}, {filename: "wrong.sql"}])("rejects invalid second migration %j", async change => {
  useConnection(createConnection([validMigration, {...secondMigration, ...change}, thirdMigration, fourthMigration, fifthMigration, sixthMigration, seventhMigration]));
  expect(await checkDatabaseReadiness()).toBe(false);
});
it.each([{checksum: "bad"}, {status: "PENDING"}, {filename: "wrong.sql"}])("rejects invalid settings migration %j", async change => {
  useConnection(createConnection([validMigration, secondMigration, {...thirdMigration, ...change}, fourthMigration, fifthMigration, sixthMigration, seventhMigration]));
  expect(await checkDatabaseReadiness()).toBe(false);
});

it("rejects readiness without invoice migration",async()=>{useConnection(createConnection([validMigration,secondMigration,thirdMigration,fourthMigration]));expect(await checkDatabaseReadiness()).toBe(false);});

it("rejects readiness without recurring migration",async()=>{useConnection(createConnection([validMigration,secondMigration,thirdMigration,fourthMigration,fifthMigration]));expect(await checkDatabaseReadiness()).toBe(false);});

it("rejects readiness without settlement migration",async()=>{useConnection(createConnection([validMigration,secondMigration,thirdMigration,fourthMigration,fifthMigration,sixthMigration]));expect(await checkDatabaseReadiness()).toBe(false);});
