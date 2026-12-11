import { describe, expect, it, vi } from "vitest";
import { AppError } from "../src/utils/app-error.js";
import {
  hashNewPassword,
  validateCurrentPassword,
  validateNewPassword,
  verifyPassword,
} from "../src/modules/auth/password.service.js";

const clean = vi.fn(async () => false);

describe("password security", () => {
  it("produces a PHC Argon2id hash with approved parameters and verifies it", async () => {
    const password = "A secure test password 2026!";
    const hash = await hashNewPassword(password, clean);
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash.length).toBeLessThanOrEqual(255);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword("incorrect", hash)).toBe(false);
  });

  it("preserves spaces and Unicode without trimming or normalization", async () => {
    const password = "  Caf\u00e9 password 2026  ";
    const hash = await hashNewPassword(password, clean);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword(password.trim(), hash)).toBe(false);
    expect(await verifyPassword(password.normalize("NFD"), hash)).toBe(false);
  });

  it("counts Unicode code points rather than UTF-16 units", () => {
    expect(() => validateNewPassword("😀".repeat(14))).toThrow(AppError);
    expect(() => validateNewPassword("😀".repeat(15))).not.toThrow();
    expect(() => validateNewPassword("😀".repeat(128))).not.toThrow();
    expect(() => validateNewPassword("😀".repeat(129))).toThrow(AppError);
    expect(() => validateCurrentPassword("😀".repeat(128))).not.toThrow();
    expect(() => validateCurrentPassword("")).toThrow(AppError);
  });

  it("rejects compromised passwords before hashing", async () => {
    await expect(hashNewPassword("Compromised password 2026", async () => true)).rejects.toMatchObject({
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  });

  it("fails closed when compromised-password checking fails or is missing", async () => {
    await expect(hashNewPassword("Secure password 2026", async () => { throw new Error("unavailable"); })).rejects.toThrow("unavailable");
    await expect(hashNewPassword("Secure password 2026", undefined as never)).rejects.toThrow("checker is required");
  });

  it("rejects malformed stored hashes safely", async () => {
    expect(await verifyPassword("valid", "not-a-hash")).toBe(false);
    expect(await verifyPassword("valid", "$argon2id$invalid")).toBe(false);
    expect(await verifyPassword("valid", "")).toBe(false);
  });
});
