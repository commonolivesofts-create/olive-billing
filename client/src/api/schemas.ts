import { z } from "zod";

export const apiIdentifierSchema = z.string().min(1);

export const apiDecimalSchema = z.string().regex(/^-?\d+(?:\.\d+)?$/);

export const apiErrorDetailSchema = z.object({
  field: z.string(),
  message: z.string(),
});

export const apiPaginationSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(100),
  totalRecords: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
});

export const apiMetaSchema = z.object({
  pagination: apiPaginationSchema.optional(),
});

export function apiSuccessSchema<T extends z.ZodType>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    message: z.string(),
    data: dataSchema,
    requestId: z.string().min(1),
    meta: apiMetaSchema.optional(),
  });
}

export const apiFailureSchema = z.object({
  success: z.literal(false),
  message: z.string(),
  data: z.null(),
  error: z.object({
    code: z.string().min(1),
    details: z.array(apiErrorDetailSchema),
  }),
  requestId: z.string().min(1),
});
