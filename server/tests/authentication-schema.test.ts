import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
const sql = readFileSync(new URL("../migrations/0002_create_authentication_tables.sql",import.meta.url),"utf8");
it("defines exactly three tables in dependency order",()=>{expect([...sql.matchAll(/CREATE TABLE (\w+)/g)].map(m=>m[1])).toEqual(["users","sessions","audit_logs"]);});
it("declares restrictive foreign keys and integrity constraints",()=>{expect(sql.match(/ON DELETE RESTRICT/g)).toHaveLength(2); for(const part of ["uq_users_email","ascii_bin","JSON_VALID(session_data)","JSON_VALID(details)","idle_expires_at <= absolute_expires_at"]) expect(sql).toContain(part);});
