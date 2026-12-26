import express from "express";

import { requestIdMiddleware } from "./middleware/request-id.js";
import { requestLogger } from "./middleware/request-logger.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { apiRateLimiter } from "./middleware/rate-limit.js";
import { notFound } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

import systemRouter from "./modules/system/system.routes.js";
import authRouter from "./modules/auth/auth.routes.js";
import settingsRouter from "./modules/settings/settings.routes.js";
import invoicesRouter from "./modules/invoices/invoices.routes.js";
import billingPlansRouter from "./modules/billing-plans/billing-plans.routes.js";
import reportsRouter from "./modules/reports/reports.routes.js";
import mastersRouter from "./modules/masters/masters.routes.js";
import { authSessionMiddleware } from "./modules/auth/auth-session.js";

const app = express();

app.disable("x-powered-by");

app.use(requestIdMiddleware);
app.use(requestLogger);
app.use(securityHeaders);

app.use("/api/v1", apiRateLimiter);

app.use(
  "/api/v1",
  express.json({
    limit: "100kb",
    strict: true,
  }),
);

// System API routes
app.use("/api/v1", systemRouter);

// Authentication session middleware and routes
app.use("/api/v1/auth", authSessionMiddleware);
app.use("/api/v1/auth", authRouter);

app.use("/api/v1/settings", authSessionMiddleware, settingsRouter);
app.use("/api/v1/masters", authSessionMiddleware, mastersRouter);
app.use("/api/v1/invoices", authSessionMiddleware, invoicesRouter);
app.use("/api/v1/billing-plans", authSessionMiddleware, billingPlansRouter);

app.use("/api/v1/reports", authSessionMiddleware, reportsRouter);

// Additional application API routes will be registered here
// as their respective modules are implemented.

app.use(notFound);
app.use(errorHandler);

export default app;
