import pino from "pino";

import { getServerConfig } from "./env.js";

const { environment } = getServerConfig();

export const logger = pino({
  level:
    environment === "test"
      ? "silent"
      : environment === "production"
        ? "info"
        : "debug",

  base: {
    service: "olive-billing-api",
    environment,
  },

  timestamp: pino.stdTimeFunctions.isoTime,

  redact: {
    paths: [
      "password",
      "dbPassword",
      "currentPassword",
      "newPassword",
      "confirmPassword",
      "token",
      "accessToken",
      "refreshToken",
      "sessionId",
      "csrfToken",
      "authorization",
      "cookie",
      "headers",
      "req.headers",
      "req.body",
      "request.headers",
      "request.body",
      "res.headers",
      "res.body",
      "response.headers",
      "response.body",
      "*.password",
      "*.dbPassword",
      "*.token",
      "*.accessToken",
      "*.refreshToken",
      "*.sessionId",
      "*.csrfToken",
    ],

    censor: "[REDACTED]",
  },
});
