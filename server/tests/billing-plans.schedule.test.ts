import { describe, expect, it } from 'vitest';
import { addDays, boundary, businessDate, periodAt } from '../src/modules/billing-plans/schedule.js';
import { planSchema, generateSchema, renewSchema, planListSchema, chainSchema } from '../src/modules/billing-plans/billing-plans.schemas.js';
const plan={customerId:'1',name:'TEST plan',contractRef:null,startDate:'2026-01-31',endDate:null,frequency:'MONTHLY',billingTiming:'ADVANCE',currency:'INR',dueDays:30,taxTreatment:'NON_GST',placeOfSupply:null,bankAccountId:null,previousInvoiceReference:null,lines:[{serviceId:null,description:'Support',sacCode:null,unit:'Month',quantity:'1',unitRate:'100',discountAmount:'10',taxRateId:null}]};
describe('Calendar and schema invariants',()=>{
  it.each([
    ['2026-01-31','MONTHLY',1,'2026-02-28'],
    ['2026-01-31','MONTHLY',2,'2026-03-31'],
    ['2024-01-30','MONTHLY',1,'2024-02-29'],
    ['2024-01-30','MONTHLY',2,'2024-03-30'],
    ['2024-02-29','YEARLY',1,'2025-02-28'],
    ['2024-02-29','YEARLY',4,'2028-02-29'],
    ['2026-11-30','QUARTERLY',1,'2027-02-28'],
    ['2026-11-15','QUARTERLY',2,'2027-05-15'],
  ] as const)('maintains civil-date anchor %s %s +%s', (start,freq,index,expected)=>expect(boundary(start,freq,index)).toBe(expected));
  it('handles IST date boundary independent of host',()=>expect(businessDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01'));
  it('calculates inclusive contiguous periods',()=>{
    const s={anchorDate:'2026-01-31',frequency:'MONTHLY',billingTiming:'ADVANCE',endDate:null} as const;
    const p=periodAt(s,s.anchorDate);
    expect(p).toEqual({periodStart:'2026-01-31',periodEnd:'2026-02-27',scheduledDate:'2026-01-31',nextPeriodStart:'2026-02-28',partial:false});
    expect(periodAt(s,p.nextPeriodStart!).periodStart).toBe(addDays(p.periodEnd,1));
  });
  it('uses inclusive end for arrears',()=>expect(periodAt({anchorDate:'2026-02-01',frequency:'MONTHLY',billingTiming:'ARREARS',endDate:null},'2026-02-01').scheduledDate).toBe('2026-02-28'));
  it('caps partial final period and stops cursor',()=>expect(periodAt({anchorDate:'2026-01-01',frequency:'MONTHLY',billingTiming:'ARREARS',endDate:'2026-01-10'},'2026-01-01')).toEqual({periodStart:'2026-01-01',periodEnd:'2026-01-10',scheduledDate:'2026-01-10',nextPeriodStart:null,partial:true}));
  it('full final period is not partial',()=>expect(periodAt({anchorDate:'2026-01-01',frequency:'MONTHLY',billingTiming:'ADVANCE',endDate:'2026-01-31'},'2026-01-01')).toMatchObject({partial:false,nextPeriodStart:null}));
  it('rejects non-boundary starts',()=>expect(()=>periodAt({anchorDate:'2026-01-31',frequency:'MONTHLY',billingTiming:'ADVANCE',endDate:null},'2026-03-28')).toThrow());
  it('validates complete plan',()=>expect(planSchema.parse(plan).active).toBe(true));
  it.each([
    {endDate:'2026-01-30'}, {startDate:'2026-02-30'}, {frequency:'WEEKLY'}, {dueDays:-1},
    {currency:'inr'}, {customerId:'0'}, {lines:[]}, {taxTreatment:'DOMESTIC'}, {nextBillDate:'2026-02-01'},
    {lines:[{...plan.lines[0],discountAmount:'101'}]}, {lines:[{...plan.lines[0],quantity:'0'}]},
    {lines:[{...plan.lines[0],unitRate:100}]},
  ])('rejects invalid plan fields %j',change=>expect(planSchema.safeParse({...plan,...change}).success).toBe(false));
  it('requires explicit decimal FX; rejects arbitrary fields',()=>{
    expect(generateSchema.parse({periodStart:'2026-01-31'})).toEqual({periodStart:'2026-01-31',fxRate:null,fxRateDate:null,confirmPartialFullRate:false});
    expect(generateSchema.safeParse({periodStart:'2026-01-31',fxRate:'0'}).success).toBe(false);
    expect(generateSchema.safeParse({periodStart:'2026-01-31',issue:true}).success).toBe(false);
  });
  it('rejects renewal missing reason',()=>expect(renewSchema.safeParse({effectiveDate:'2026-01-31',reason:'',plan}).success).toBe(false));
  it('rejects reversed date filters',()=>{
    expect(planListSchema.safeParse({dueFrom:'2026-02-01',dueTo:'2026-01-01'}).success).toBe(false);
    expect(chainSchema.safeParse({periodFrom:'2026-02-01',periodTo:'2026-01-01'}).success).toBe(false);
  });
});
