import { apiGet, apiRequest } from "./client";

import {
  authEmptyDataSchema,
  authUserDataSchema,
  csrfTokenSchema,
} from "./auth.schemas";

import type { ChangePasswordRequest, LoginRequest } from "./auth.schemas";

export function getAuthCsrfToken(signal?: AbortSignal) {
  return apiGet("/auth/csrf-token", csrfTokenSchema, {
    signal,
  });
}

export function login(credentials: LoginRequest, signal?: AbortSignal) {
  return apiRequest("/auth/login", authUserDataSchema, {
    method: "POST",
    body: {
      email: credentials.email,
      password: credentials.password,
    },
    signal,
  });
}

export function getCurrentUser(signal?: AbortSignal) {
  return apiGet("/auth/me", authUserDataSchema, {
    signal,
  });
}

export function logout(signal?: AbortSignal) {
  return apiRequest("/auth/logout", authEmptyDataSchema, {
    method: "POST",
    signal,
  });
}

export function changePassword(
  credentials: ChangePasswordRequest,
  signal?: AbortSignal,
) {
  return apiRequest("/auth/change-password", authEmptyDataSchema, {
    method: "POST",
    body: {
      currentPassword: credentials.currentPassword,
      newPassword: credentials.newPassword,
    },
    signal,
  });
}
