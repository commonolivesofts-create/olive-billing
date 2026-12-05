import type { PoolConnection } from "mysql2/promise";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/database/pool.js", () => ({
  pool: {
    getConnection: vi.fn(),
  },
}));

import { pool } from "../src/database/pool.js";

import { withTransaction } from "../src/database/transaction.js";

const getConnection = vi.mocked(pool.getConnection);

function createConnection() {
  return {
    beginTransaction: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue(undefined),
    rollback: vi.fn().mockResolvedValue(undefined),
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

describe("Database transaction utility", () => {
  it("commits successful operations and releases the connection", async () => {
    const connection = createConnection();

    useConnection(connection);

    const callback = vi.fn().mockResolvedValue("success");

    const result = await withTransaction(callback);

    expect(result).toBe("success");

    expect(callback).toHaveBeenCalledWith(connection);

    expect(connection.beginTransaction).toHaveBeenCalledTimes(1);

    expect(connection.commit).toHaveBeenCalledTimes(1);

    expect(connection.release).toHaveBeenCalledTimes(1);

    expect(connection.rollback).not.toHaveBeenCalled();

    expect(connection.destroy).not.toHaveBeenCalled();
  });

  it("rolls back failed operations and preserves the original error", async () => {
    const connection = createConnection();

    useConnection(connection);

    const originalError = new Error("Operation failed");

    await expect(
      withTransaction(async () => {
        throw originalError;
      }),
    ).rejects.toBe(originalError);

    expect(connection.rollback).toHaveBeenCalledTimes(1);

    expect(connection.release).toHaveBeenCalledTimes(1);

    expect(connection.commit).not.toHaveBeenCalled();

    expect(connection.destroy).not.toHaveBeenCalled();
  });

  it("preserves connection acquisition failures", async () => {
    const originalError = new Error("Connection unavailable");

    getConnection.mockRejectedValue(originalError);

    const callback = vi.fn();

    await expect(withTransaction(callback)).rejects.toBe(originalError);

    expect(callback).not.toHaveBeenCalled();

    expect(getConnection).toHaveBeenCalledTimes(1);
  });

  it("destroys the connection when transaction initialization fails", async () => {
    const connection = createConnection();

    const originalError = new Error("Begin failed");

    connection.beginTransaction.mockRejectedValue(originalError);

    useConnection(connection);

    const callback = vi.fn();

    await expect(withTransaction(callback)).rejects.toBe(originalError);

    expect(callback).not.toHaveBeenCalled();

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();

    expect(connection.commit).not.toHaveBeenCalled();

    expect(connection.rollback).not.toHaveBeenCalled();
  });

  it("discards the connection when commit fails without retrying", async () => {
    const connection = createConnection();

    const originalError = new Error("Commit failed");

    connection.commit.mockRejectedValue(originalError);

    useConnection(connection);

    const callback = vi.fn().mockResolvedValue("success");

    await expect(withTransaction(callback)).rejects.toBe(originalError);

    expect(callback).toHaveBeenCalledTimes(1);

    expect(connection.commit).toHaveBeenCalledTimes(1);

    expect(connection.rollback).toHaveBeenCalledTimes(1);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();
  });

  it("preserves the original error when rollback fails", async () => {
    const connection = createConnection();

    const originalError = new Error("Operation failed");

    connection.rollback.mockRejectedValue(new Error("Rollback failed"));

    useConnection(connection);

    await expect(
      withTransaction(async () => {
        throw originalError;
      }),
    ).rejects.toBe(originalError);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();

    expect(connection.commit).not.toHaveBeenCalled();
  });

  it("handles combined commit and rollback failures safely", async () => {
    const connection = createConnection();

    const originalError = new Error("Commit failed");

    connection.commit.mockRejectedValue(originalError);

    connection.rollback.mockRejectedValue(new Error("Rollback failed"));

    useConnection(connection);

    await expect(withTransaction(async () => "success")).rejects.toBe(
      originalError,
    );

    expect(connection.commit).toHaveBeenCalledTimes(1);

    expect(connection.rollback).toHaveBeenCalledTimes(1);

    expect(connection.destroy).toHaveBeenCalledTimes(1);

    expect(connection.release).not.toHaveBeenCalled();
  });
});
