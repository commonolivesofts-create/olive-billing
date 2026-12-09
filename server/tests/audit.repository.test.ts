import { it, expect, vi } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { insertAuthAudit } from "../src/modules/audit/audit.repository.js";
it("inserts only allowlisted fields", async () => {
  const execute = vi.fn();
  await insertAuthAudit({execute} as unknown as PoolConnection, {action:"LOGIN_FAILED", password:"secret"} as Parameters<typeof insertAuthAudit>[1]);
  expect(execute).toHaveBeenCalledWith(expect.stringMatching(/^INSERT INTO audit_logs/),[null,"LOGIN_FAILED","AUTHENTICATION",null,null]);
});
it("rejects invalid actor before SQL", async () => {
  const execute = vi.fn();
  await expect(insertAuthAudit({execute} as unknown as PoolConnection,{action:"LOGOUT",actorUserId:"1 OR 1=1"})).rejects.toThrow();
  expect(execute).not.toHaveBeenCalled();
});
it.each([
  {action: "UNKNOWN"}, {action: "LOGOUT", actorUserId: "0"},
  {action: "LOGOUT", actorUserId: "18446744073709551616"},
  {action: "LOGOUT", requestId: "secret"},
])("rejects invalid audit input %j", async event => {
  const execute = vi.fn();
  await expect(insertAuthAudit({execute} as unknown as PoolConnection,
    event as Parameters<typeof insertAuthAudit>[1])).rejects.toThrow();
  expect(execute).not.toHaveBeenCalled();
});
