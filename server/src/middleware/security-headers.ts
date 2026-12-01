
import helmet from "helmet";

import { getEnvironment } from "../config/env.js";

const isProduction = getEnvironment() === "production";

export const securityHeaders = isProduction
  ? helmet()
  : helmet({
      strictTransportSecurity: false,

      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests": null,
        },
      },
    });
