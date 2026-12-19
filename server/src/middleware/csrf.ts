import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

import { ERROR_CODES } from "../constants/error-codes.js";
import { AppError } from "../utils/app-error.js";

const developmentOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];

export interface CsrfOptions {
  /** Require `Content-Type: application/json` (default true). */
  requireJson?: boolean;
  /** Require `Content-Type: multipart/form-data` (used by asset uploads). */
  requireMultipart?: boolean;
}

/**
 * Shared mutation protection for P03 and P04.
 * Verifies the session CSRF token, rejects browser cross-site writes and
 * enforces the expected request media type. Existing architecture uses
 * relative same-origin requests; only browser-supplied origin headers are checked.
 */
export function csrfProtection(options: CsrfOptions = {}): RequestHandler {
  const requireJson = options.requireJson ?? true;
  const requireMultipart = options.requireMultipart ?? false;

  return (req, _res, next) => {
    const expected = Buffer.from(req.session.csrfToken ?? "");
    const supplied = Buffer.from(req.get("X-CSRF-Token") ?? "");
    if (!expected.length || expected.length !== supplied.length || !timingSafeEqual(expected, supplied))
      throw new AppError(403, ERROR_CODES.CSRF_INVALID, "Invalid CSRF token.");

    if (req.get("Sec-Fetch-Site") === "cross-site")
      throw new AppError(403, ERROR_CODES.FORBIDDEN, "Cross-site request rejected.");

    const originHeader = req.get("Origin");
    const refererHeader = req.get("Referer");
    if (originHeader || refererHeader) {
      const allowed = new Set<string>();
      if (process.env.NODE_ENV !== "production") for (const origin of developmentOrigins) allowed.add(origin);
      try {
        if (process.env.APP_ORIGIN?.trim()) allowed.add(new URL(process.env.APP_ORIGIN).origin);
        if (!allowed.has(new URL(originHeader ?? refererHeader!).origin)) throw new Error("Untrusted origin");
      } catch {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, "Untrusted request origin.");
      }
    }

    if (requireJson && !req.is("application/json"))
      throw new AppError(415, ERROR_CODES.BAD_REQUEST, "JSON request body required.");
    if (requireMultipart && !req.is("multipart/form-data"))
      throw new AppError(415, ERROR_CODES.BAD_REQUEST, "Multipart request body required.");

    next();
  };
}
