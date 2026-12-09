import express from "express";
import session from "express-session";
import request from "supertest";
import { beforeEach, expect, it, vi } from "vitest";
import type { SessionData } from "express-session";
const { execute } = vi.hoisted(() => ({execute: vi.fn()}));
vi.mock("../src/database/transaction.js", () => ({withTransaction: async (fn: (c: unknown) => unknown) => fn({execute})}));
import { MariaDbSessionStore } from "../src/modules/auth/session-store.js";
import { bootstrapSession, establishAuthenticatedSession } from "../src/modules/auth/session-lifecycle.js";
import { replaceVerifiedPassword } from "../src/modules/auth/password-revocation.js";
const rows = new Map<string, {session_data: string; user_id: string | null}>();
let hash = "old";
const store = new MariaDbSessionStore({idleMs: 60000, absoluteMs: 120000});
beforeEach(() => {
  rows.clear(); hash = "old"; execute.mockReset();
  execute.mockImplementation(async (sql: string, p: unknown[]) => {
    if (sql.startsWith("SELECT password_hash")) return [[{password_hash: hash, is_active: 1}], []];
    if (sql.startsWith("INSERT INTO sessions")) {
      if (rows.has(String(p[0]))) throw new Error("duplicate");
      rows.set(String(p[0]), {user_id: p[1] as string | null, session_data: String(p[2])});
    } else if (sql.startsWith("SELECT session_data")) return [[...(rows.has(String(p[0])) ? [rows.get(String(p[0]))] : [])], []];
    else if (sql.startsWith("UPDATE sessions SET session_data")) {
      const row = rows.get(String(p[2]));
      if (!row || row.user_id !== p[3]) return [{affectedRows: 0}, []];
      row.session_data = String(p[0]);
    } else if (sql.startsWith("DELETE FROM sessions WHERE id")) rows.delete(String(p[0]));
    else if (sql.startsWith("DELETE FROM sessions WHERE user_id")) {
      for (const [id, row] of rows) if (row.user_id === p[0]) rows.delete(id);
    } else if (sql.startsWith("UPDATE users")) hash = String(p[0]);
    return [{affectedRows: 1}, []];
  });
});
function app() {
  const a = express();
  a.use(session({secret: "synthetic-test-secret-not-for-deployment", store, resave: false, saveUninitialized: false, cookie: {maxAge: 60000}}));
  // Test-only routes: no production authentication or CSRF bypass is installed.
  a.get("/csrf", async (req,res) => {res.json({token: await bootstrapSession(req,store), sid: req.sessionID});});
  a.post("/login", async (req,res) => {await establishAuthenticatedSession(req,store,"1","old"); res.json({sid:req.sessionID});});
  a.get("/me", (req,res) => {res.json({user: req.session.userId ?? null});});
  a.post("/logout", (req,res,next) => {req.session.destroy(e => e ? next(e) : res.sendStatus(204));});
  return a;
}
it("persists bootstrap, rotates SID on login, retrieves and destroys session", async () => {
  const agent = request.agent(app());
  const first = await agent.get("/csrf").expect(200);
  const again = await agent.get("/csrf").expect(200);
  expect(again.body).toEqual(first.body);
  const login = await agent.post("/login").expect(200);
  expect(login.body.sid).not.toBe(first.body.sid);
  expect(rows.has(first.body.sid)).toBe(false);
  expect((await agent.get("/me").expect(200)).body.user).toBe("1");
  await agent.post("/logout").expect(204);
  expect(rows.has(login.body.sid)).toBe(false);
  expect((await agent.get("/me").expect(200)).body.user).toBeNull();
});
it("rejects stale save and old verified hash after password replacement", async () => {
  const agent = request.agent(app());
  await agent.get("/csrf").expect(200);
  const login = await agent.post("/login").expect(200);
  const stale = JSON.parse(rows.get(login.body.sid)!.session_data) as SessionData;
  await replaceVerifiedPassword(store,"1","old","new");
  await expect(new Promise<void>((resolve,reject) => store.set(login.body.sid,stale,e=>e?reject(e):resolve()))).rejects.toThrow();
  await expect(store.reserve("fresh",stale,"old")).rejects.toThrow();
  expect(rows.size).toBe(0);
  expect((await agent.get("/me").expect(200)).body.user).toBeNull();
  const sql = execute.mock.calls.map(c=>String(c[0]));
  const update = sql.findIndex(s=>s.startsWith("UPDATE users"));
  expect(sql[update-1]).toContain("FOR UPDATE");
  expect(sql[update+1]).toContain("DELETE FROM sessions WHERE user_id");
  expect(sql[update+2]).toContain("INSERT INTO audit_logs");
});
