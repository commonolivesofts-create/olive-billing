import type { Request } from "express";
import { randomBytes } from "node:crypto";
import { MariaDbSessionStore } from "./session-store.js";

const save = (req: Request) => new Promise<void>((resolve, reject) =>
  req.session.save(error => error ? reject(error) : resolve()));
const regenerate = (req: Request) => new Promise<void>((resolve, reject) =>
  req.session.regenerate(error => error ? reject(error) : resolve()));

/** Only for the CSRF bootstrap endpoint. Existing sessions are never reserved again. */
export async function bootstrapSession(req: Request, store: MariaDbSessionStore): Promise<string> {
  if (req.session.csrfToken) return req.session.csrfToken;
  // Always generate a fresh SID, even if a loaded session has no token.
  if (req.session.userId) throw new Error("Invalid authenticated session");
  await regenerate(req);
  req.session.csrfToken = randomBytes(32).toString("hex");
  await store.reserve(req.sessionID, req.session);
  await save(req);
  return req.session.csrfToken;
}

/** Call only after password verification and CSRF validation. */
export async function establishAuthenticatedSession(req: Request, store: MariaDbSessionStore,
  userId: string, verifiedPasswordHash: string): Promise<void> {
  await regenerate(req);
  req.session.userId = userId;
  req.session.csrfToken = randomBytes(32).toString("hex");
  try {
    await store.reserve(req.sessionID, req.session, verifiedPasswordHash);
    await save(req);
  } catch (error) {
    await new Promise<void>((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
    throw error;
  }
}
