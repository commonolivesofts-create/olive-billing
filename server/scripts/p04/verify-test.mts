/**
 * Live TEST verification with real DB and P02 authentication.
 * Run only through verify-test.ps1. Synthetic records are retained inactive
 * (no hard deletes and no changes to existing user-created masters).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { getDatabaseConfig, getEnvironment } from "../../src/config/env.js";

const config = getDatabaseConfig();
if (getEnvironment() !== "test" || config.database !== "olive_billing_test" ||
    config.host !== "127.0.0.1" || config.port !== 3307 || config.user !== "olive_billing_test_app")
  throw new Error("Refusing to run outside the established local Olive Billing TEST account.");

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
let password = Buffer.from(Buffer.concat(chunks).toString("ascii").trim(), "base64").toString("utf8");
if (!password) throw new Error("Missing TEST login password.");

const { default: app } = await import("../../src/app.js");
const { pool } = await import("../../src/database/pool.js");
const agent = request.agent(app);
const authBase = "/api/v1/auth";
const base = "/api/v1/masters";
const suffix = randomUUID().slice(0, 12);
let csrf = "";
let loggedIn = false;
let current = "login";
const fixtureIds: Array<{kind:string;id:string}> = [];

function exact(response: request.Response, status: number) {
  // Never echo response bodies, cookies or credentials on failure.
  if (response.status !== status) throw new Error(`Expected HTTP ${status}, received ${response.status} (request ID ${response.headers["x-request-id"] ?? "unknown"}).`);
  if (status < 400) assert.equal(response.body.success, true);
  else assert.equal(response.body.success, false);
  return response.body.data;
}
async function create(kind: string, data: object) {
  const value = exact(await agent.post(base + "/" + kind).set("X-CSRF-Token", csrf).send(data), 201);
  assert.match(value.id, /^[1-9][0-9]*$/);
  fixtureIds.push({kind,id:value.id});
  return value;
}
async function edit(kind: string, id: string, data: object) {
  return exact(await agent.put(`${base}/${kind}/${id}`).set("X-CSRF-Token",csrf).send(data),200);
}
async function read(kind: string, id: string) {
  return exact(await agent.get(`${base}/${kind}/${id}`),200);
}
async function status(kind: string, id: string, active: boolean, expected = 200) {
  return exact(await agent.patch(`${base}/${kind}/${id}/status`).set("X-CSRF-Token",csrf).send({active}),expected);
}

try {
  exact(await request(app).get(base+"/customers"),401);
  csrf = exact(await agent.get(authBase+"/csrf-token"),200).csrfToken;
  exact(await agent.post(authBase+"/login").set("X-CSRF-Token",csrf).send({email:"integration.test@olive-billing.invalid",password}),200);
  password = "";
  loggedIn = true;
  csrf = exact(await agent.get(authBase+"/csrf-token"),200).csrfToken;
  console.log("PASS - TEST authentication and anonymous rejection");

  const customer = {name:`P04-TEST-${suffix}`,contact:null,email:"test@example.invalid",phone:null,address:"Synthetic TEST address",country:"IN",state:"Maharashtra",pin:"411001",gstin:null,gstType:"UNREGISTERED",currency:"INR",dueDays:30};
  const tax = {name:`P04-TEST-${suffix}`,treatment:"TAXABLE",gstPercent:"18",effectiveFrom:"2026-04-01",effectiveTo:null};

  current = "customer";
  exact(await agent.post(base+"/customers").send(customer),403);
  exact(await agent.post(base+"/customers").set("X-CSRF-Token",csrf).send({...customer,dueDays:-1}),422);
  const c = await create("customers",customer);
  assert.equal((await read("customers",c.id)).name,customer.name);
  const updated = await edit("customers",c.id,{...customer,dueDays:45});
  assert.equal(updated.customerCode,c.customerCode);
  assert.equal((await read("customers",c.id)).dueDays,45);
  exact(await agent.post(base+"/customers").set("X-CSRF-Token",csrf).send(customer),409);
  const list = await agent.get(base+"/customers").query({search:suffix,status:"active",page:1,limit:25});
  assert.equal(exact(list,200).some((item:{id:string})=>item.id===c.id),true);
  assert.equal(list.body.meta.pagination.totalRecords,1);
  assert.equal((await status("customers",c.id,false)).active,false);
  assert.equal((await status("customers",c.id,true)).active,true);
  console.log("PASS - Customer create, persistence, update, duplicate, list, deactivate and reactivate");

  current = "tax rate";
  exact(await agent.post(base+"/tax-rates").set("X-CSRF-Token",csrf).send({...tax,treatment:"EXEMPT"}),422);
  const t = await create("tax-rates",tax);
  assert.equal((await read("tax-rates",t.id)).gstPercent,"18.000000");
  await edit("tax-rates",t.id,{...tax,gstPercent:"12.5"});
  assert.equal((await read("tax-rates",t.id)).gstPercent,"12.500000");
  console.log("PASS - Tax rate validation and decimal persistence");

  current = "service";
  const service = {code:`P04-${suffix}`,name:`P04-TEST-${suffix}`,description:"Synthetic TEST service",category:"SOFTWARE",sac:"998313",unit:"Hour",rate:"100.123456",currency:"INR",taxRateId:t.id};
  exact(await agent.post(base+"/services").set("X-CSRF-Token",csrf).send({...service,taxRateId:"18446744073709551615"}),422);
  const s = await create("services",service);
  assert.equal((await read("services",s.id)).rate,"100.123456");
  assert.equal((await read("services",s.id)).taxRateId,t.id);
  await edit("services",s.id,{...service,rate:"99.01"});
  assert.equal((await read("services",s.id)).rate,"99.010000");
  exact(await agent.post(base+"/services").set("X-CSRF-Token",csrf).send(service),409);
  await status("tax-rates",t.id,false,409);
  assert.equal((await status("services",s.id,false)).active,false);
  assert.equal((await status("tax-rates",t.id,false)).active,false);
  exact(await agent.patch(`${base}/services/${s.id}/status`).set("X-CSRF-Token",csrf).send({active:true}),422);
  assert.equal((await status("tax-rates",t.id,true)).active,true);
  assert.equal((await status("services",s.id,true)).active,true);
  console.log("PASS - Service create, persistence, update, tax reference and status protection");
  console.log("PASS - P04 live API checks");
} catch (error) {
  console.error(`FAIL - ${current}: ${error instanceof Error && error.message.startsWith("Expected HTTP") ? error.message : "Assertion or operation failed."}`);
  process.exitCode = 1;
} finally {
  password = "";
  // Last created first: service, then tax, then customer.
  for (const item of fixtureIds.reverse()) {
    try {
      assert.equal((await status(item.kind,item.id,false)).active,false);
    } catch {
      console.error(`Fixture deactivation failed: ${item.kind}/${item.id}. Review TEST only.`);
      process.exitCode = 1;
    }
  }
  if (loggedIn) {
    try { exact(await agent.post(authBase+"/logout").set("X-CSRF-Token",csrf).send({}),200); }
    catch { console.error("TEST logout failed."); process.exitCode = 1; }
  }
  await pool.end();
  if (!process.exitCode) console.log("P04 TEST VERIFICATION PASSED - synthetic fixtures retained inactive.");
}
