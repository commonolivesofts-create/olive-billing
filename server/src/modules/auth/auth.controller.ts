import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";

import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { withTransaction } from "../../database/transaction.js";
import { insertAuthAudit } from "../audit/audit.repository.js";

import {
  bootstrapSession,
  establishAuthenticatedSession,
} from "./session-lifecycle.js";
import { authSessionStore } from "./auth-session.js";
import {
  findAuthUserByEmail,
  findAuthUserById,
  toPublicAuthUser,
} from "./user.repository.js";
import {
  hashNewPassword,
  validateCurrentPassword,
  validateNewPassword,
  verifyPassword,
} from "./password.service.js";
import { replaceVerifiedPassword } from "./password-revocation.js";

function requestId(req: Request): string {
  return req.res?.locals.requestId as string;
}

function requireCsrf(req: Request): void {
  const expected = req.session.csrfToken;
  const received = req.get("X-CSRF-Token");

  if (!expected || !received) {
    throw new AppError(403, ERROR_CODES.CSRF_INVALID, "Invalid CSRF token.");
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(received);

  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AppError(403, ERROR_CODES.CSRF_INVALID, "Invalid CSRF token.");
  }
}

function requireUserId(req: Request): string {
  if (!req.session.userId) {
    throw new AppError(
      401,
      ERROR_CODES.UNAUTHENTICATED,
      "Authentication required.",
    );
  }

  return req.session.userId;
}

function credentials(body: unknown): {
  email: string;
  password: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(
      422,
      ERROR_CODES.VALIDATION_ERROR,
      "Invalid login request.",
    );
  }

  const input = body as Record<string, unknown>;

  if (
    typeof input.email !== "string" ||
    input.email.length < 1 ||
    input.email.length > 254 ||
    typeof input.password !== "string"
  ) {
    throw new AppError(
      422,
      ERROR_CODES.VALIDATION_ERROR,
      "Invalid login request.",
    );
  }

  validateCurrentPassword(input.password);

  return {
    email: input.email,
    password: input.password,
  };
}

async function audit(
  action: "LOGIN_SUCCEEDED" | "LOGIN_FAILED" | "LOGOUT",
  actorUserId: string | undefined,
  id: string,
): Promise<void> {
  await withTransaction(async (connection) => {
    await insertAuthAudit(connection, {
      action,
      actorUserId,
      requestId: id,
    });
  });
}

export const getCsrfToken: RequestHandler = async (req, res) => {
  const csrfToken = await bootstrapSession(req, authSessionStore);

  sendSuccess(res, 200, "CSRF token retrieved", { csrfToken }, requestId(req));
};

export const login: RequestHandler = async (req, res) => {
  requireCsrf(req);

  const { email, password } = credentials(req.body);
  const user = await findAuthUserByEmail(email);

  const verified =
    user?.isActive === true &&
    (await verifyPassword(password, user.passwordHash));

  if (!verified || !user) {
    await audit("LOGIN_FAILED", undefined, requestId(req));

    throw new AppError(
      401,
      ERROR_CODES.INVALID_CREDENTIALS,
      "Invalid email or password.",
    );
  }

  await establishAuthenticatedSession(
    req,
    authSessionStore,
    user.id,
    user.passwordHash,
  );

  try {
    await audit("LOGIN_SUCCEEDED", user.id, requestId(req));
  } catch (error) {
    try {
      await new Promise<void>((resolve, reject) => {
        req.session.destroy((destroyError) =>
          destroyError ? reject(destroyError) : resolve(),
        );
      });
    } catch {
      // Do not replace the original audit failure.
      // A failed destroy must remain observable through server logging.
    }

    res.clearCookie("olive.sid", { path: "/" });
    throw error;
  }

  sendSuccess(
    res,
    200,
    "Login successful",
    { user: toPublicAuthUser(user) },
    requestId(req),
  );
};

export const me: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const user = await findAuthUserById(userId);

  if (!user?.isActive) {
    throw new AppError(
      401,
      ERROR_CODES.UNAUTHENTICATED,
      "Authentication required.",
    );
  }

  sendSuccess(
    res,
    200,
    "Current user retrieved",
    { user: toPublicAuthUser(user) },
    requestId(req),
  );
};

export const logout: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  requireCsrf(req);

  await withTransaction(async (connection) => {
    await authSessionStore.destroyInTransaction(
      connection,
      req.sessionID,
      userId,
    );

    await insertAuthAudit(connection, {
      action: "LOGOUT",
      actorUserId: userId,
      requestId: requestId(req),
    });
  });

  res.clearCookie("olive.sid", { path: "/" });

  sendSuccess(res, 200, "Logout successful", {}, requestId(req));
};

export const changePassword: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  requireCsrf(req);

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "Invalid request.");
  }

  const { currentPassword, newPassword } = req.body;

  validateCurrentPassword(currentPassword);
  validateNewPassword(newPassword);

  const user = await findAuthUserById(userId);

  if (
    !user?.isActive ||
    !(await verifyPassword(currentPassword, user.passwordHash))
  ) {
    throw new AppError(
      401,
      ERROR_CODES.INVALID_CREDENTIALS,
      "Invalid current password.",
    );
  }

  const replacementHash = await hashNewPassword(newPassword);

  await replaceVerifiedPassword(
    authSessionStore,
    user.id,
    user.passwordHash,
    replacementHash,
    requestId(req),
  );

  // replaceVerifiedPassword has already committed the password update,
  // revoked all user sessions, and written the audit in one transaction.
  // Clear the browser cookie without attempting a second session deletion.
  res.clearCookie("olive.sid", { path: "/" });

  sendSuccess(res, 200, "Password changed successfully", {}, requestId(req));
};
