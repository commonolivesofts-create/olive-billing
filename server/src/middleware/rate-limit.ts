
import { rateLimit } from "express-rate-limit";

import { ERROR_CODES } from "../constants/error-codes.js";
import { AppError } from "../utils/app-error.js";

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,

  limit: 300,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  statusCode: 429,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,

  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        ERROR_CODES.RATE_LIMIT_EXCEEDED,
        "Too many requests. Please try again later.",
      ),
    );
  },
});
