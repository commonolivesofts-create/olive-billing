import "express-session";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
  }
}

export interface SessionPolicy {
  idleMs: number;
  absoluteMs: number;
}
