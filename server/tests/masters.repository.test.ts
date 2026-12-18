import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomerInput, ServiceInput } from "../src/modules/masters/masters.schemas.js";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), withTransaction: vi.fn() }));
vi.mock("../src/database/transaction.js", () => ({withTransaction:mocks.withTransaction}));
import { listMasters, saveMaster, changeMasterStatus, getMaster } from "../src/modules/masters/masters.repository.js";

const customer: CustomerInput = {name:"Test",contact:null,email:null,phone:null,address:"Synthetic",country:"IN",state:"MH",pin:null,gstin:null,gstType:"UNREGISTERED",currency:"INR",dueDays:30};
const service: ServiceInput = {code:"SVC",name:"Test",description:"Test",category:null,sac:null,unit:"Hour",rate:"1.123456",currency:"INR",taxRateId:"2"};
const ctx = { actorUserId:"1", requestId:"00000000-0000-4000-8000-000000000000" };
const row = { id:"9007199254740993",name:"Test",active:1,createdAt:"2026-12-17 10:00:00.000",updatedAt:"2026-12-17 10:00:00.000" };
beforeEach(() => { mocks.execute.mockReset(); mocks.withTransaction.mockReset(); mocks.withTransaction.mockImplementation(async work => work({execute:mocks.execute})); });
describe("P04 repository", () => {
  it("parameterizes search, escapes wildcards and returns stable pagination", async () => {
    mocks.execute.mockResolvedValueOnce([[{total:26}]]).mockResolvedValueOnce([[row]]);
    const result = await listMasters("customers",{page:2,limit:25,search:"a%_!",status:"active",sortBy:"name",sortOrder:"asc"});
    expect(result.meta.pagination).toMatchObject({totalRecords:26,totalPages:2,hasNextPage:false,hasPreviousPage:true});
    expect(result.data[0]).toMatchObject({id:row.id,active:true,createdAt:"2026-12-17T10:00:00.000Z"});
    expect(mocks.execute.mock.calls[0][1]).toEqual([1,...Array(6).fill("%a!%!_!!%")]);
    expect(mocks.execute.mock.calls[1][0]).toContain("ORDER BY customers.name ASC, customers.id ASC");
    expect(mocks.execute.mock.calls[1][1].slice(-2)).toEqual([25,25]);
  });
  it("rejects resource-incompatible sorting before executing SQL",async()=>{
    await expect(listMasters("services",{page:1,limit:25,search:"",status:"all",sortBy:"effectiveFrom",sortOrder:"asc"})).rejects.toMatchObject({statusCode:422});
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("generates an immutable customer code, uses exact large ID and audits in the same transaction",async()=>{
    mocks.execute.mockResolvedValueOnce([{}]).mockResolvedValueOnce([[{id:row.id}]]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([[row]]);
    expect(await saveMaster("customers",customer,ctx)).toMatchObject({id:row.id,active:true});
    expect(mocks.withTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.execute.mock.calls[0][1].at(-1)).toMatch(/^CUS-[0-9A-F-]{36}$/);
    expect(mocks.execute.mock.calls[2][0]).toContain("INSERT INTO audit_logs");
    expect(mocks.execute.mock.calls[2][1]).toEqual(["1","MASTER_CREATED","CUSTOMER",row.id,ctx.requestId]);
  });
  it("converts database uniqueness failures to safe conflicts",async()=>{
    mocks.execute.mockRejectedValueOnce(Object.assign(new Error("private SQL"),{code:"ER_DUP_ENTRY"}));
    await expect(saveMaster("customers",customer,ctx)).rejects.toMatchObject({statusCode:409,code:"DUPLICATE_RECORD"});
  });
  it("rejects missing and inactive tax references",async()=>{
    for (const rows of [[],[{is_active:0}]]) {
      mocks.execute.mockResolvedValueOnce([rows]);
      await expect(saveMaster("services",service,ctx)).rejects.toMatchObject({statusCode:422});
    }
    expect(mocks.execute.mock.calls.every(call=>String(call[0]).includes("FOR UPDATE"))).toBe(true);
  });
  it("updates without changing customer code or status",async()=>{
    mocks.execute.mockResolvedValueOnce([[row]]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([[row]]);
    await saveMaster("customers",customer,ctx,row.id);
    expect(mocks.execute.mock.calls[0][0]).toContain("FOR UPDATE");
    const sql = mocks.execute.mock.calls[1][0];
    expect(sql).not.toContain("customer_code");
    expect(sql).not.toContain("is_active");
  });
  it("prevents deactivation of tax rates used by active services",async()=>{
    mocks.execute.mockResolvedValueOnce([[row]]).mockResolvedValueOnce([[{id:"9"}]]);
    await expect(changeMasterStatus("tax-rates","2",false,ctx)).rejects.toMatchObject({statusCode:409,code:"INVALID_STATUS"});
    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });
  it("does not write or audit a status no-op",async()=>{
    mocks.execute.mockResolvedValueOnce([[row]]);
    await expect(changeMasterStatus("customers",row.id,true,ctx)).resolves.toMatchObject({active:true});
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });
  it("returns 404 for missing records",async()=>{
    mocks.execute.mockResolvedValueOnce([[]]);
    await expect(getMaster("customers","9")).rejects.toMatchObject({statusCode:404});
  });
});
