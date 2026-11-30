import express from "express";
import { randomUUID } from "node:crypto";

import { notFound } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

const app = express();

app.disable("x-powered-by");

app.use((_req, res, next) => {
  const requestId = randomUUID();

  res.locals.requestId = requestId;

  res.setHeader("X-Request-Id", requestId);

  next();
});

app.use(
  "/api/v1",
  express.json({
    limit: "100kb",
    strict: true,
  }),
);

// Application API routes will be registered here
// as their respective modules are implemented.

app.use(notFound);

app.use(errorHandler);

export default app;
