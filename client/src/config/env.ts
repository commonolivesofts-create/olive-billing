const apiBaseUrl: unknown = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

if (apiBaseUrl !== "/api/v1") {
  throw new Error(
    "Invalid environment configuration: VITE_API_BASE_URL must be /api/v1.",
  );
}

export const env = Object.freeze({
  apiBaseUrl,
});
