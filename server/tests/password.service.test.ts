import { describe, expect, it } from "vitest";
import { AppError } from "../src/utils/app-error.js";
import {
  hashNewPassword,
  validateCurrentPassword,
  validateNewPassword,
  verifyPassword,
} from "../src/modules/auth/password.service.js";

describe("password security", () => {
  it("produces a PHC Argon2id hash with approved parameters and verifies it", async () => {
    const password = "A secure test password 2026!";
    const hash = await hashNewPassword(password);

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash.length).toBeLessThanOrEqual(255);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword("incorrect", hash)).toBe(false);
  });

  it("preserves spaces and Unicode without trimming or normalization", async () => {
    const password = "  Caf\u00e9 password 2026  ";
    const hash = await hashNewPassword(password);

    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword(password.trim(), hash)).toBe(false);
    expect(await verifyPassword(password.normalize("NFD"), hash)).toBe(false);
  });

  it("counts Unicode code points rather than UTF-16 units", () => {
    const emoji = "\u{1F600}";

    expect(() => validateNewPassword(emoji.repeat(14))).toThrow(AppError);
    expect(() => validateNewPassword(emoji.repeat(15))).not.toThrow();
    expect(() => validateNewPassword(emoji.repeat(128))).not.toThrow();
    expect(() => validateNewPassword(emoji.repeat(129))).toThrow(AppError);
    expect(() => validateCurrentPassword(emoji.repeat(128))).not.toThrow();
    expect(() => validateCurrentPassword("")).toThrow(AppError);
  });

  it("rejects malformed stored hashes safely", async () => {
    expect(await verifyPassword("valid", "not-a-hash")).toBe(false);
    expect(await verifyPassword("valid", "$argon2id$invalid")).toBe(false);
    expect(await verifyPassword("valid", "")).toBe(false);
  });
});
