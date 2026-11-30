import type { RequestHandler } from "express";

import { ERROR_CODES } from "../constants/error-codes.js";
import { AppError } from "../utils/app-error.js";

export const notFound: RequestHandler = (_req, _res, next) => {
  next(
    new AppError(404, ERROR_CODES.NOT_FOUND, "Requested resource not found."),
  );
};
