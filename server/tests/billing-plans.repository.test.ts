import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/app-error.js';
import { businessDate } from '../src/modules/billing-plans/schedule.js';
import { planSchema,generateSchema } from '../src/modules/billing-plans/billing-plans.schemas.js';
const m=vi.hoisted(()=>({execute:vi.fn(),query:vi.fn(),saveDraft:vi.fn(),stateCode:vi.fn()}));
vi.mock('../src/database/transaction.js',()=>({withTransaction:(f:(c:unknown)=>unknown)=>f({execute:m.execute,query:m.query})}));
vi.mock('../src/modules/invoices/invoices.repository.js',()=>({saveDraftInTransaction:m.saveDraft,stateCode:m.stateCode}));
import { automaticCandidates, createPlan, updatePlan, changeStatus, renewPlan, generateCycle, projectSchedule } from '../src/modules/billing-plans/billing-plans.repository.js';
const actor={userId:'1',requestId:'test-request'};
const template=planSchema.parse({customerId:'1',name:'Synthetic',contractRef:null,startDate:'2026-01-01',endDate:null,frequency:'MONTHLY',billingTiming:'ADVANCE',currency:'INR',dueDays:30,taxTreatment:'NON_GST',placeOfSupply:null,bankAccountId:null,previousInvoiceReference:null,lines:[{serviceId:null,description:'Monthly support',sacCode:null,unit:'Month',quantity:'1',unitRate:'200',discountAmount:'0',taxRateId:null}]});
const fixture=()=>({id:'1',customer_id:'1',name:'Synthetic',contract_ref:null,start_date:'2026-01-01',end_date:null,frequency:'MONTHLY',billing_timing:'ADVANCE',anchor_date:'2026-01-01',next_period_start:'2026-01-01',next_bill_date:'2026-01-01',currency:'INR',due_days:30,tax_treatment:'NON_GST',place_of_supply:null,bank_account_id:null,status:'ACTIVE',predecessor_plan_id:null,previous_invoice_reference:null,version:1});
let p:Record<string,any>,prior:Record<string,any>|null,generated:Record<string,any>|null,existing:Record<string,any>|null,hasHistory:boolean;
const line={service_id:null,description:'Monthly support',sac_code:null,unit:'Month',quantity:'1.000000',unit_rate:'200.000000',discount_amount:'0.000000',tax_rate_id:null};
const baseCycle={id:'3',billing_plan_id:'1',period_start:'2026-01-01',period_end:'2026-01-31',scheduled_date:'2026-01-01',invoice_id:'7',status:'GENERATED',generated_at:'2026-03-01 00:00:00.000',last_error:null,invoice_status:'DRAFT',invoice_no:null};
const gen=generateSchema.parse({periodStart:'2026-01-01'}),today='2026-03-01';
const calls=(fragment:string)=>m.execute.mock.calls.filter(([sql])=>String(sql).includes(fragment));
beforeEach(()=>{
  p=fixture();prior=null;generated=null;existing=null;hasHistory=false;
  m.saveDraft.mockReset().mockResolvedValue({id:'7',status:'DRAFT'});
  m.execute.mockImplementation(async(sql:string,args:any[]=[])=>{
    if(sql.startsWith('SELECT * FROM billing_plans'))return [[p],[]];
    if(sql.startsWith('SELECT p.* FROM billing_plans'))return [[p],[]];
    if(sql.startsWith('SELECT * FROM billing_plan_lines'))return [[line],[]];
    if(sql.startsWith('SELECT * FROM customers'))return [[{id:'1',currency:p.currency,country_code:'IN',gst_type:'UNREGISTERED'}],[]];
    if(sql.startsWith('SELECT name FROM customers'))return [[{name:'Synthetic customer'}],[]];
    if(sql.startsWith('SELECT id FROM billing_plans WHERE predecessor'))return [[],[]];
    if(sql.startsWith('SELECT id FROM billing_cycles'))return [[...(hasHistory?[{id:'3'}]:[])],[]];
    if(sql.startsWith('SELECT invoice_id FROM billing_cycles'))return [[...(prior?[prior]:[])],[]];
    if(sql.startsWith('SELECT b.*,i.status')&&sql.includes('LEFT JOIN'))return [[...(existing?[existing]:[])],[]];
    if(sql.startsWith('SELECT b.*,i.status')&&sql.includes('JOIN invoices'))return [[...(generated?[generated]:[])],[]];
    if(sql.includes('LAST_INSERT_ID'))return [[{id:'1'}],[]];
    if(sql.startsWith('INSERT INTO billing_cycles')&&sql.includes("'GENERATED'"))generated={...baseCycle,period_start:args[1],period_end:args[2],scheduled_date:args[3],invoice_id:args[4]};
    if(sql.startsWith('UPDATE billing_plans SET next_period_start='))p={...p,next_period_start:args[0],next_bill_date:args[1],status:args[3],version:p.version+1};
    if(sql.startsWith('UPDATE billing_plans SET status=?'))p={...p,status:args[0],version:p.version+1};
    return [{affectedRows:1},[]];
  });
});
describe('Recurring transaction orchestration (mock SQL)',()=>{
  it('creates plan and line templates and audit event with parameterized SQL',async()=>{
    const r=await createPlan(template,actor);
    expect(r.id).toBe('1');expect(calls('INSERT INTO billing_plans')).toHaveLength(1);
    expect(calls('INSERT INTO billing_plans')[0][1]).toHaveLength(19);
    expect(calls('INSERT INTO billing_plan_lines')).toHaveLength(1);expect(calls('INSERT INTO billing_plan_events')).toHaveLength(1);
  });
  it('rejects update with stale version before writes',async()=>{await expect(updatePlan('1',template,'"0"',actor)).rejects.toMatchObject({statusCode:412});expect(calls('UPDATE billing_plans')).toHaveLength(0);});
  it('does not mutate used template',async()=>{hasHistory=true;await expect(updatePlan('1',template,'"1"',actor)).rejects.toMatchObject({statusCode:409});expect(calls('DELETE FROM billing_plan_lines')).toHaveLength(0);});
  it('creates linked draft and advances exactly one overdue period, without sequence operations',async()=>{
    const r=await generateCycle('1',gen,'"1"',actor,false,today);
    expect(r).toMatchObject({kind:'success',created:true,data:{invoiceId:'7',status:'GENERATED'}});
    expect(m.saveDraft).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({documentType:'BILLING_PERIOD',periodStart:'2026-01-01',periodEnd:'2026-01-31',invoiceDate:today,dueDate:'2026-03-31'}),null,undefined,actor,{billingPlanId:'1',sourceInvoiceId:null});
    expect(p.next_period_start).toBe('2026-02-01');
    expect(calls('FOR UPDATE').length).toBeGreaterThan(0);expect(calls('document_sequences')).toHaveLength(0);
  });
  it('replays existing cycle even with stale version or renewed plan',async()=>{
    existing=baseCycle;p.status='RENEWED';
    expect(await generateCycle('1',gen,'"0"',actor,false,today)).toMatchObject({kind:'success',created:false,data:{invoiceId:'7'}});
    expect(m.saveDraft).not.toHaveBeenCalled();expect(calls('UPDATE billing_plans')).toHaveLength(0);
  });
  it('links previous draft',async()=>{prior={invoice_id:'6'};await generateCycle('1',gen,'"1"',actor,false,today);expect(m.saveDraft.mock.calls[0][5]).toEqual({billingPlanId:'1',sourceInvoiceId:'6'});});
  it('does not skip an overdue period',async()=>{await expect(generateCycle('1',{...gen,periodStart:'2026-02-01'},'"1"',actor,false,today)).rejects.toMatchObject({statusCode:409});expect(m.saveDraft).not.toHaveBeenCalled();});
  it('blocks early generation',async()=>{await expect(generateCycle('1',gen,'"1"',actor,false,'2025-12-31')).rejects.toMatchObject({statusCode:409});expect(m.saveDraft).not.toHaveBeenCalled();});
  it('blocks paused plan and stale generation',async()=>{p.status='PAUSED';await expect(generateCycle('1',gen,'"1"',actor,false,today)).rejects.toMatchObject({statusCode:409});await expect(generateCycle('1',gen,'"0"',actor,false,today)).rejects.toMatchObject({statusCode:412});});
  it('records failed validation and leaves cursor unchanged',async()=>{
    m.saveDraft.mockRejectedValueOnce(new AppError(422,'VALIDATION_ERROR','Inactive master'));
    await expect(generateCycle('1',gen,'"1"',actor,false,today)).rejects.toMatchObject({statusCode:409});
    expect(m.query).toHaveBeenCalledWith('ROLLBACK TO SAVEPOINT recurring_draft');
    expect(calls("'FAILED'")).not.toHaveLength(0);expect(p.next_period_start).toBe('2026-01-01');expect(calls('UPDATE billing_plans')).toHaveLength(0);
  });
  it('allows failed cycle manual retry and skips automatic retries',async()=>{
    existing={...baseCycle,status:'FAILED',invoice_id:null};
    expect(await generateCycle('1',gen,'"1"',actor,true,today)).toEqual({kind:'skipped'});
    expect(m.saveDraft).not.toHaveBeenCalled();
    expect(await generateCycle('1',gen,'"1"',actor,false,today)).toMatchObject({kind:'success',created:true});
  });
  it('propagates unknown SQL failure without advancing',async()=>{
    m.saveDraft.mockRejectedValueOnce(new Error('DB unavailable'));
    await expect(generateCycle('1',gen,'"1"',actor,false,today)).rejects.toThrow('DB unavailable');expect(calls('UPDATE billing_plans')).toHaveLength(0);
  });
  it('requires explicit FX; skips auto FX',async()=>{
    p.currency='USD';
    expect(await generateCycle('1',gen,'"1"',actor,true,today)).toEqual({kind:'skipped'});
    await expect(generateCycle('1',gen,'"1"',actor,false,today)).rejects.toMatchObject({statusCode:422});
    await generateCycle('1',{...gen,fxRate:'84.22',fxRateDate:today},'"1"',actor,false,today);
    expect(m.saveDraft.mock.calls[0][1]).toMatchObject({currency:'USD',fxRate:'84.22'});
  });
  it('requires manual confirmation of partial final period, then completes plan',async()=>{
    p.end_date='2026-01-15';
    expect(await generateCycle('1',gen,'"1"',actor,true,today)).toEqual({kind:'skipped'});
    await expect(generateCycle('1',gen,'"1"',actor,false,today)).rejects.toMatchObject({statusCode:422});
    await generateCycle('1',{...gen,confirmPartialFullRate:true},'"1"',actor,false,today);
    expect(p.status).toBe('COMPLETED');expect(p.next_period_start).toBeNull();expect(calls('INSERT INTO billing_plan_events')).toHaveLength(1);
  });
  it('pause/resume does not move next date',async()=>{
    await changeStatus('1',false,{effectiveDate:businessDate(),reason:'Paused'},'"1"',actor);
    expect(p.status).toBe('PAUSED');await changeStatus('1',true,{effectiveDate:businessDate(),reason:'Resumed'},'"2"',actor);
    expect(p.status).toBe('ACTIVE');expect(p.next_period_start).toBe('2026-01-01');
  });
  it('rejects unsupported future lifecycle date',async()=>{await expect(changeStatus('1',false,{effectiveDate:'9998-12-31',reason:'Future'},'"1"',actor)).rejects.toMatchObject({statusCode:422});});
  it('renews contiguous plan and retains predecessor invoices',async()=>{
    prior={invoice_id:'6'};p.next_period_start='2026-02-01';
    await renewPlan('1',{effectiveDate:'2026-02-01',reason:'Rate change',plan:{...template,startDate:'2026-02-01'}},'"1"',actor);
    expect(calls("status='RENEWED'")[0][1]).toEqual(['2026-01-31','1']);
    expect(calls('UPDATE invoices')).toHaveLength(0);expect(calls('INSERT INTO billing_plans')[0][1].at(-1)).toBe('1');
  });
  it('rejects gaps on renewal',async()=>{prior={invoice_id:'6'};p.next_period_start='2026-02-01';await expect(renewPlan('1',{effectiveDate:'2026-03-01',reason:'Rate change',plan:{...template,startDate:'2026-03-01'}},'"1"',actor)).rejects.toMatchObject({statusCode:422});});
  it('limits scheduler to due full INR cycles and no recorded failures',async()=>{
    await automaticCandidates(today);
    expect(calls('SELECT p.*')[0][0]).toContain("p.currency='INR'");
    expect(calls('SELECT p.*')[0][0]).toContain('next_period_partial=0');expect(calls('SELECT p.*')[0][0]).toContain("b.status='FAILED'");expect(calls('SELECT p.*')[0][0]).toContain('LIMIT 20');
  });
});

it("projects bounded oldest-first periods without changing cursor",async()=>{const r=await projectSchedule("1",{through:"2026-04-01",limit:2},"2026-03-01");expect(r.periods.map(x=>x.periodStart)).toEqual(["2026-01-01","2026-02-01"]);expect(r.periods.map(x=>x.canGenerate)).toEqual([true,false]);expect(r.nextCursor).toBe("2026-03-01");expect(calls("UPDATE billing_plans")).toHaveLength(0);});
