import { afterEach, describe, expect, it, vi } from "vitest";
import { dashboardFiltersSchema, historyFiltersSchema, exportCustomerHistory, getDashboard, getCustomerHistory } from "../../api/reports";
const pagination={page:1,limit:25,totalRecords:0,totalPages:0,hasNextPage:false,hasPreviousPage:false};
const empty={items:[],pagination};
const summary={asOf:"2026-12-26",currencySummary:[]};
function response(data:unknown){return new Response(JSON.stringify({success:true,message:"OK",requestId:"fixture",data}),{headers:{"Content-Type":"application/json"}});}
afterEach(()=>vi.unstubAllGlobals());
describe("P12 reporting contracts",()=>{
 it("rejects reversed date and service period ranges",()=>{expect(dashboardFiltersSchema.safeParse({dateFrom:"2026-12-31",dateTo:"2026-12-01"}).success).toBe(false);expect(historyFiltersSchema.safeParse({periodFrom:"2026-12-31",periodTo:"2026-12-01"}).success).toBe(false);});
 it("rejects invalid currency, FY and unknown filters",()=>{expect(historyFiltersSchema.safeParse({currency:"inr"}).success).toBe(false);expect(historyFiltersSchema.safeParse({financialYear:"2026-28"}).success).toBe(false);expect(dashboardFiltersSchema.safeParse({status:"ISSUED"}).success).toBe(false);});
 it("loads all six dashboard sections",async()=>{const mock=vi.fn().mockResolvedValue(response({...summary,upcomingRenewals:empty,dueBillingPlans:empty,dueDrafts:empty,issuedInvoices:empty,unpaidInvoices:empty,overdueInvoices:empty}));vi.stubGlobal("fetch",mock);const result=await getDashboard({currency:"INR"},1,25);expect(result.data.dueBillingPlans.items).toEqual([]);expect(String(mock.mock.calls[0][0])).toContain("currency=INR");});
 it("passes history filters and pagination",async()=>{const mock=vi.fn().mockResolvedValue(response({...summary,...empty}));vi.stubGlobal("fetch",mock);await getCustomerHistory({customerId:"8",financialYear:"2026-27",periodFrom:"2026-04-01",status:"ISSUED",paymentStatus:"PARTIAL"},2,25);const url=String(mock.mock.calls[0][0]);for(const value of ["customerId=8","financialYear=2026-27","periodFrom=2026-04-01","status=ISSUED","paymentStatus=PARTIAL","page=2"])expect(url).toContain(value);});
 it("exports CSV with filters and no pagination",async()=>{const mock=vi.fn().mockResolvedValue(new Response("id,currency\r\n",{headers:{"Content-Type":"text/csv; charset=utf-8"}}));vi.stubGlobal("fetch",mock);expect(await exportCustomerHistory({currency:"INR"})).toBeInstanceOf(Blob);expect(String(mock.mock.calls[0][0])).toContain("currency=INR");expect(String(mock.mock.calls[0][0])).not.toContain("page=");expect(mock.mock.calls[0][1]).toMatchObject({credentials:"same-origin",cache:"no-store"});});
 it("rejects non-CSV responses",async()=>{vi.stubGlobal("fetch",vi.fn().mockResolvedValue(response({})));await expect(exportCustomerHistory({})).rejects.toThrow("Invalid CSV response");});
 it("reports export cap rejection",async()=>{vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify({error:{code:"VALIDATION_ERROR"}}),{status:422})));await expect(exportCustomerHistory({})).rejects.toThrow("10,000");});
});
