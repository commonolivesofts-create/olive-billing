import { describe, expect, it } from "vitest";
import { customerSchema, serviceSchema, taxRateSchema, masterId, listSchema, statusSchema } from "../src/modules/masters/masters.schemas.js";

const customer = { name: " Test customer ", contact: null, email: "test@example.invalid", phone: null, address: "Test billing address", country: "IN", state: "Maharashtra", pin: "411001", gstin: null, gstType: "UNREGISTERED", currency: "INR", dueDays: 30 };
const service = { code: "svc-test", name: "Test service", description: "Testing", category: "SOFTWARE", sac: "998313", unit: "Hour", rate: "100.123456", currency: "INR", taxRateId: "18446744073709551615" };
const tax = { name: "Test tax", treatment: "TAXABLE", gstPercent: "18.000000", effectiveFrom: "2026-04-01", effectiveTo: null };

describe("P04 master validation", () => {
  it("normalizes customer text, preserving identifiers", () => {
    expect(customerSchema.parse(customer)).toMatchObject({ name: "Test customer", pin: "411001", dueDays: 30 });
  });
  it.each([{gstType: "REGISTERED"}, {gstType: "COMPOSITION"}, {gstType:"SEZ"}, {pin:"12345"}, {dueDays:1.5}, {dueDays:366}, {country:"India"}, {email:"bad"}, {gstin:"not a gstin"}, {active:false}])("rejects invalid customer values %j", change => {
    expect(customerSchema.safeParse({...customer,...change}).success).toBe(false);
  });
  it("preserves decimal strings and normalizes service code", () => {
    expect(serviceSchema.parse(service)).toMatchObject({code:"SVC-TEST", rate:"100.123456", taxRateId:"18446744073709551615"});
  });
  it.each([{rate:12}, {rate:"1e3"}, {rate:"-1"}, {rate:"1.1234567"}, {rate:"123456789012345"}, {taxRateId:"abc"}, {taxRateId:"18446744073709551616"}, {sac:"ABC"}, {id:"1"}])("rejects invalid service values %j", change => {
    expect(serviceSchema.safeParse({...service,...change}).success).toBe(false);
  });
  it("accepts taxable and approved zero-percent classifications", () => {
    expect(taxRateSchema.safeParse(tax).success).toBe(true);
    for (const treatment of ["EXEMPT","NIL_RATED","ZERO_RATED","NON_GST"]) expect(taxRateSchema.safeParse({...tax,treatment,gstPercent:"0"}).success).toBe(true);
  });
  it.each([{gstPercent:"100.000001"}, {gstPercent:"18e0"}, {treatment:"EXEMPT"}, {effectiveTo:"2026-03-31"}, {effectiveFrom:"2026-02-30"}, {effectiveFrom:"0000-01-01"}])("rejects invalid tax values %j", change => {
    expect(taxRateSchema.safeParse({...tax,...change}).success).toBe(false);
  });
  it("validates unsigned bigint IDs without converting to JS numbers", () => {
    for (const invalid of ["0","-1","1e2","foo","18446744073709551616","01"]) expect(masterId.safeParse(invalid).success).toBe(false);
    expect(masterId.parse("18446744073709551615")).toBe("18446744073709551615");
  });
  it("bounds query parameters, rejects unsafe sort and requires boolean status", () => {
    expect(listSchema.parse({})).toMatchObject({page:1,limit:25,status:"active",sortBy:"name",sortOrder:"asc"});
    expect(listSchema.parse({ page:"2", limit:"100", status:"all" })).toMatchObject({page:2,limit:100,status:"all"});
    for (const bad of [{limit:"101"},{page:"0"},{search:["a","b"]},{sortBy:"name; DROP TABLE users"},{extra:"1"}]) expect(listSchema.safeParse(bad).success).toBe(false);
    expect(statusSchema.safeParse({active:"false"}).success).toBe(false);
  });
});
