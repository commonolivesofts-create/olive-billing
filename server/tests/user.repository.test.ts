import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getConnection: vi.fn(),
  execute: vi.fn(),
  release: vi.fn(),
}));

vi.mock("../src/database/pool.js", () => ({
  pool: { getConnection: mocks.getConnection },
}));

import {
  findAuthUserByEmail,
  findAuthUserById,
  toPublicAuthUser,
  updateLastLoginAt,
} from "../src/modules/auth/user.repository.js";

const row = {
  id: "18446744073709551615",
  name: "Test User",
  email: "test@example.com",
  password_hash: "$argon2id$v=19$m=19456,t=2,p=1$example$example",
  is_active: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getConnection.mockResolvedValue({
    execute: mocks.execute,
    release: mocks.release,
  });
});

describe("authentication user repository", () => {
  it("looks up email with a parameter and preserves BIGINT as a string", async () => {
    mocks.execute.mockResolvedValue([[row], []]);
    const user = await findAuthUserByEmail("test@example.com");
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringMatching(/FROM users WHERE email = \? LIMIT 1/),
      ["test@example.com"],
    );
    expect(user).toEqual({
      id: row.id, name: row.name, email: row.email,
      passwordHash: row.password_hash, isActive: true,
    });
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it("returns null when an email is not found", async () => {
    mocks.execute.mockResolvedValue([[], []]);
    expect(await findAuthUserByEmail("missing@example.com")).toBeNull();
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it("rejects invalid email lookup without querying the database", async () => {
    expect(await findAuthUserByEmail("")).toBeNull();
    expect(await findAuthUserByEmail("x".repeat(255))).toBeNull();
    expect(mocks.getConnection).not.toHaveBeenCalled();
  });

  it("looks up a user by a full unsigned BIGINT identifier", async () => {
    mocks.execute.mockResolvedValue([[{ ...row, is_active: 0 }], []]);
    const user = await findAuthUserById(row.id);
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringMatching(/FROM users WHERE id = \? LIMIT 1/),
      [row.id],
    );
    expect(user?.isActive).toBe(false);
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it.each(["0", "01", "-1", "1 OR 1=1", "18446744073709551616", ""]) (
    "does not query for invalid user ID %j", async userId => {
      expect(await findAuthUserById(userId)).toBeNull();
      expect(mocks.getConnection).not.toHaveBeenCalled();
    },
  );

  it("returns only public fields from a user", () => {
    const publicUser = toPublicAuthUser({
      id: row.id, name: row.name, email: row.email,
      passwordHash: row.password_hash, isActive: true,
    });
    expect(publicUser).toEqual({ id: row.id, name: row.name, email: row.email });
    expect(JSON.stringify(publicUser)).not.toContain("password");
  });

  it("updates last-login timestamp with a parameterized query", async () => {
    mocks.execute.mockResolvedValue([{ affectedRows: 1 }, []]);
    await updateLastLoginAt("123");
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringMatching(/^UPDATE users SET last_login_at = UTC_TIMESTAMP\(3\)/),
      ["123"],
    );
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it("rejects invalid last-login identifiers before SQL", async () => {
    await expect(updateLastLoginAt("1 OR 1=1")).rejects.toThrow("Invalid user identifier");
    expect(mocks.getConnection).not.toHaveBeenCalled();
  });

  it("releases the connection after a database query error", async () => {
    mocks.execute.mockRejectedValue(new Error("Database unavailable"));
    await expect(findAuthUserByEmail("test@example.com")).rejects.toThrow("Database unavailable");
    expect(mocks.release).toHaveBeenCalledOnce();
  });
});
