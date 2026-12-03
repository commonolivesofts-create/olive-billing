import { z } from "zod";

import { apiGet } from "./client";

export const healthSchema = z.object({
  status: z.literal("healthy"),
});

export const readinessSchema = z.object({
  status: z.literal("ready"),
});

export type HealthData = z.infer<typeof healthSchema>;

export type ReadinessData = z.infer<typeof readinessSchema>;

export function getHealth(signal?: AbortSignal) {
  return apiGet("/health", healthSchema, {
    signal,
  });
}

export function getReadiness(signal?: AbortSignal) {
  return apiGet("/ready", readinessSchema, {
    signal,
  });
}
