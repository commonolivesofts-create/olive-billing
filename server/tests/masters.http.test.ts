import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../src/utils/app-error.js";
import { ERROR_CODES } from "../src/constants/error-codes.js";
import { requestIdMiddleware } from "../src/middleware/request-id.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { notFound } from "../src/middleware/not-found.js";
const mocks = vi.hoisted(() => ({ findAuthUserById:vi.fn(), listMasters:vi.fn(), getMaster:vi.fn(), saveMaster:vi.fn(), changeMasterStatus:vi.fn() }));
vi.mock("../src/modules/auth/user.repository.js",()=>({findAuthUserById:mocks.findAuthUserById}));
vi.mock("../src/modules/masters/masters.repository.js",()=>({listMasters:mocks.listMasters,getMaster:mocks.getMaster,saveMaster:mocks.saveMaster,changeMasterStatus:mocks.changeMasterStatus}));
import router from "../src/modules/masters/masters.routes.js";

const app = express();
app.use(requestIdMiddleware,express.json(),(req,_res,next)=>{
  // Test fixture only. The application uses real P02 session middleware.
  req.session = {userId:req.get("X-Test-User") ?? undefined,csrfToken:"test-csrf"} as typeof req.session;
  next();
});
app.use("/api/v1/masters",router);
app.use(notFound,errorHandler);
const base="/api/v1/masters";
const customer = {name:"Test",contact:null,email:null,phone:null,address:"Test address",country:"IN",state:"MH",pin:null,gstin:null,gstType:"UNREGISTERED",currency:"INR",dueDays:30};
const row = {...customer,id:"1",customerCode:"CUS-TEST",active:true};
const authed = {"X-Test-User":"1","X-CSRF-Token":"test-csrf"};
beforeEach(()=>{
  mocks.findAuthUserById.mockResolvedValue({isActive:true});
  mocks.listMasters.mockResolvedValue({data:[row],meta:{pagination:{page:1,limit:25,totalRecords:1,totalPages:1,hasNextPage:false,hasPreviousPage:false}}});
  mocks.getMaster.mockResolvedValue(row);
  mocks.saveMaster.mockResolvedValue(row);
  mocks.changeMasterStatus.mockResolvedValue({...row,active:false});
});
describe("P04 HTTP contracts",()=>{
  it.each(["customers","services","tax-rates"])("protects anonymous %s reads",async kind=>{
    expect((await request(app).get(base+"/"+kind)).status).toBe(401);
    expect(mocks.listMasters).not.toHaveBeenCalled();
  });
  it("rejects an inactive user",async()=>{
    mocks.findAuthUserById.mockResolvedValue({isActive:false});
    expect((await request(app).get(base+"/customers").set(authed)).status).toBe(401);
  });
  it("returns an array, meta and matching request ID with no-store",async()=>{
    const res=await request(app).get(base+"/customers?limit=25&status=all").set(authed);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([row]);
    expect(res.body.meta.pagination.totalRecords).toBe(1);
    expect(res.body.requestId).toBe(res.headers["x-request-id"]);
    expect(res.headers["cache-control"]).toContain("no-store");
  });
  it("rejects missing and incorrect CSRF",async()=>{
    for(const headers of [{"X-Test-User":"1"},{"X-Test-User":"1","X-CSRF-Token":"incorrect"}]) {
      const res=await request(app).post(base+"/customers").set(headers as Record<string,string>).send(customer);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("CSRF_INVALID");
    }
    expect(mocks.saveMaster).not.toHaveBeenCalled();
  });
  it("rejects explicitly cross-site mutation",async()=>{
    expect((await request(app).post(base+"/customers").set(authed).set("Sec-Fetch-Site","cross-site").send(customer)).status).toBe(403);
  });
  it("rejects an untrusted Origin and accepts the local frontend origin",async()=>{
    expect((await request(app).post(base+"/customers").set(authed).set("Origin","https://untrusted.example.invalid").send(customer)).status).toBe(403);
    expect((await request(app).post(base+"/customers").set(authed).set("Origin","http://127.0.0.1:5173").send(customer)).status).toBe(201);
  });
  it("rejects invalid payload and ID",async()=>{
    expect((await request(app).post(base+"/customers").set(authed).send({...customer,dueDays:-1})).status).toBe(422);
    expect((await request(app).get(base+"/customers/invalid").set(authed)).status).toBe(422);
    expect(mocks.saveMaster).not.toHaveBeenCalled();
  });
  it("creates, reads, updates and deactivates",async()=>{
    const created=await request(app).post(base+"/customers").set(authed).send(customer);
    expect(created.status).toBe(201);
    expect(created.body.data.id).toBe("1");
    expect((await request(app).get(base+"/customers/1").set(authed)).status).toBe(200);
    expect((await request(app).put(base+"/customers/1").set(authed).send(customer)).status).toBe(200);
    const status=await request(app).patch(base+"/customers/1/status").set(authed).send({active:false});
    expect(status.status).toBe(200);
    expect(status.body.data.active).toBe(false);
    expect(mocks.changeMasterStatus).toHaveBeenCalledWith("customers","1",false,expect.objectContaining({actorUserId:"1"}));
  });
  it("maps a duplicate or missing record to standard errors",async()=>{
    mocks.saveMaster.mockRejectedValueOnce(new AppError(409,ERROR_CODES.DUPLICATE_RECORD,"Duplicate record"));
    expect((await request(app).post(base+"/customers").set(authed).send(customer)).body.error.code).toBe("DUPLICATE_RECORD");
    mocks.getMaster.mockRejectedValueOnce(new AppError(404,ERROR_CODES.NOT_FOUND,"Missing"));
    expect((await request(app).get(base+"/customers/9").set(authed)).status).toBe(404);
  });
  it("does not expose a hard-delete route",async()=>{
    expect((await request(app).delete(base+"/customers/1").set(authed)).status).toBe(404);
  });
});
