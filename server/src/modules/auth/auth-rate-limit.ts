import { rateLimit } from "express-rate-limit";

import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";

export const authLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        ERROR_CODES.RATE_LIMIT_EXCEEDED,
        "Too many login attempts. Please try again later.",
      ),
    );
  },
});
