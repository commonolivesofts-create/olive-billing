
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  getConnection: vi.fn(),
  end: vi.fn(),
  createPool: vi.fn(),
}));

vi.mock("mysql2/promise", () => ({
  default: {
    createPool: mocks.createPool.mockReturnValue({
      getConnection: mocks.getConnection,
      end: mocks.end,
    }),
  },
}));

vi.mock("../src/config/env.js", () => ({
  getDatabaseConfig: () => ({
    host: "127.0.0.1",
    port: 3307,
    database: "mock_database",
    user: "mock_user",
    password: "mock-test-value",
  }),
}));

import { pool } from "../src/database/pool.js";

import {
  DATABASE_SQL_MODE,
} from "../src/database/session-settings.js";

function createConnection() {
  return {
    query: vi.fn().mockResolvedValue([[], []]),
    release: vi.fn(),
    destroy: vi.fn(),
  };
}

beforeEach(() => {
  mocks.getConnection.mockReset();

  mocks.end.mockReset();

  mocks.end.mockResolvedValue(undefined);
});

describe("Secure database connection pool", () => {
  it("initializes UTC and strict SQL mode before returning a connection", async () => {
    const connection = createConnection();

    mocks.getConnection.mockResolvedValue(connection);

    const result = await pool.getConnection();

    expect(result).toBe(connection);

    expect(connection.query).toHaveBeenNthCalledWith(
      1,
      "SET SESSION time_zone = ?",
      ["+00:00"],
    );

    expect(connection.query).toHaveBeenNthCalledWith(
      2,
      "SET SESSION sql_mode = ?",
      [DATABASE_SQL_MODE],
    );

    expect(connection.destroy).not.toHaveBeenCalled();
  });

  it("initializes a reused connection on every acquisition", async () => {
    const connection = createConnection();

    mocks.getConnection.mockResolvedValue(connection);

    await pool.getConnection();

    connection.release();

    await pool.getConnection();

    expect(connection.query).toHaveBeenCalledTimes(4);
  });

  it("destroys a connection when timezone initialization fails", async () => {
    const connection = createConnection();

    const error = new Error("Timezone initialization failed");

    connection.query.mockRejectedValueOnce(error);

    mocks.getConnection.mockResolvedValue(connection);

    await expect(pool.getConnection()).rejects.toBe(error);

    expect(connection.query).toHaveBeenCalledTimes(1);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();
  });

  it("destroys a connection when SQL mode initialization fails", async () => {
    const connection = createConnection();

    const error = new Error("SQL mode initialization failed");

    connection.query
      .mockResolvedValueOnce([[], []])
      .mockRejectedValueOnce(error);

    mocks.getConnection.mockResolvedValue(connection);

    await expect(pool.getConnection()).rejects.toBe(error);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();
  });

  it("preserves connection acquisition failures", async () => {
    const error = new Error("Connection unavailable");

    mocks.getConnection.mockRejectedValue(error);

    await expect(pool.getConnection()).rejects.toBe(error);
  });

  it("closes the underlying connection pool", async () => {
    await pool.end();

    expect(mocks.end).toHaveBeenCalledTimes(1);
  });
});
