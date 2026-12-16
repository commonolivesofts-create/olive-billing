import { z } from "zod";

import { apiIdentifierSchema } from "./schemas";

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

function passwordCodePointLength(value: string): number {
  return Array.from(value).length;
}

export const authUserSchema = z.object({
  id: apiIdentifierSchema,
  name: z.string().min(1),
  email: z.email(),
});

export const csrfTokenSchema = z.object({
  csrfToken: z
    .string()
    .min(1)
    .refine((value) => value.trim().length > 0, {
      message: "Invalid CSRF token.",
    }),
});

export const authUserDataSchema = z.object({
  user: authUserSchema,
});

export const authEmptyDataSchema = z.strictObject({});

export const loginRequestSchema = z.strictObject({
  email: z.email({
    message: "Enter a valid email address.",
  }),
  password: z
    .string()
    .refine((value) => passwordCodePointLength(value) >= 1, {
      message: "Enter your password.",
    })
    .refine((value) => passwordCodePointLength(value) <= PASSWORD_MAX_LENGTH, {
      message: "Password must not exceed 128 characters.",
    }),
});

export const newPasswordSchema = z
  .string()
  .refine((value) => passwordCodePointLength(value) >= PASSWORD_MIN_LENGTH, {
    message: "Password must contain at least 15 characters.",
  })
  .refine((value) => passwordCodePointLength(value) <= PASSWORD_MAX_LENGTH, {
    message: "Password must not exceed 128 characters.",
  });

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: z
    .string()
    .refine((value) => passwordCodePointLength(value) >= 1, {
      message: "Enter your current password.",
    })
    .refine((value) => passwordCodePointLength(value) <= PASSWORD_MAX_LENGTH, {
      message: "Password must not exceed 128 characters.",
    }),
  newPassword: newPasswordSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;

export type CsrfTokenData = z.infer<typeof csrfTokenSchema>;

export type AuthUserData = z.infer<typeof authUserDataSchema>;

export type AuthEmptyData = z.infer<typeof authEmptyDataSchema>;

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
