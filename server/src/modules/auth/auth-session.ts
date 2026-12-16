import session from "express-session";

import { getEnvironment } from "../../config/env.js";
import { MariaDbSessionStore } from "./session-store.js";

const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;

export const authSessionStore = new MariaDbSessionStore({
  idleMs: SESSION_IDLE_MS,
  absoluteMs: SESSION_ABSOLUTE_MS,
});

const isProduction = getEnvironment() === "production";

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters.");
}

export const authSessionMiddleware = session({
  name: "olive.sid",
  secret: sessionSecret,
  store: authSessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_IDLE_MS,
  },
});
