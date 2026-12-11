import argon2 from "argon2";
import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";

const PASSWORD_MIN_CODE_POINTS = 15;
const PASSWORD_MAX_CODE_POINTS = 128;
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export type CompromisedPasswordChecker = (password: string) => Promise<boolean>;

function codePointLength(value: string): number {
  return Array.from(value).length;
}

export function validateCurrentPassword(password: unknown): asserts password is string {
  if (typeof password !== "string" || codePointLength(password) < 1 || codePointLength(password) > PASSWORD_MAX_CODE_POINTS) {
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "Invalid password input.");
  }
}

export function validateNewPassword(password: unknown): asserts password is string {
  if (typeof password !== "string" || codePointLength(password) < PASSWORD_MIN_CODE_POINTS || codePointLength(password) > PASSWORD_MAX_CODE_POINTS) {
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "New password must contain 15 to 128 Unicode code points.");
  }
}

/** Caller must supply an approved, fail-closed compromised-password checker. */
export async function hashNewPassword(
  password: string,
  isCompromised: CompromisedPasswordChecker,
): Promise<string> {
  validateNewPassword(password);
  if (typeof isCompromised !== "function") {
    throw new Error("Compromised-password checker is required.");
  }
  if (await isCompromised(password)) {
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "Choose a different password.");
  }
  const hash = await argon2.hash(password, ARGON2_OPTIONS);
  if (hash.length > 255) {
    throw new Error("Password hash exceeds database column capacity.");
  }
  return hash;
}

/** Malformed or unsupported stored hashes are rejected without exposing their contents. */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  validateCurrentPassword(password);
  if (typeof storedHash !== "string" || !storedHash.startsWith("$argon2id$")) {
    return false;
  }
  try {
    return await argon2.verify(storedHash, password);
  } catch {
    return false;
  }
}
