import type { RequestHandler } from "express";
import type { ZodType } from "zod";

import { ERROR_CODES } from "../constants/error-codes.js";
import type { ErrorDetail } from "../types/api-response.js";
import { AppError } from "../utils/app-error.js";

export function validateRequest(schema: ZodType): RequestHandler {
  return async (req, res, next) => {
    const result = await schema.safeParseAsync({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      const details: ErrorDetail[] = result.error.issues.map((issue) => {
        const path = issue.path.map(String);

        if (path[0] === "body" && path.length > 1) {
          path.shift();
        }

        let message: string;

        switch (issue.code) {
          case "invalid_type":
            message = "Required or invalid value type.";
            break;

          case "too_small":
            message = "Value is below the minimum requirement.";
            break;

          case "too_big":
            message = "Value exceeds the maximum allowed limit.";
            break;

          case "invalid_format":
            message = "Invalid value format.";
            break;

          case "invalid_value":
            message = "Value is not allowed.";
            break;

          case "unrecognized_keys":
            message = "Unexpected fields are not allowed.";
            break;

          default:
            message = "Invalid value.";
        }

        return {
          field: path.join(".") || "request",
          message,
        };
      });

      return next(
        new AppError(
          422,
          ERROR_CODES.VALIDATION_ERROR,
          "Validation failed",
          details,
        ),
      );
    }

    res.locals.validated = result.data;

    next();
  };
}
