import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { z } from 'zod';
import { withTransaction } from '../../database/transaction.js';
import { AppError } from '../../utils/app-error.js';
import { draftSchema } from '../invoices/invoice.schemas.js';
import { saveDraftInTransaction, stateCode, type Actor } from '../invoices/invoices.repository.js';
import { addDays, businessDate, periodAt, type Schedule } from './schedule.js';
import type { PlanInput, GenerateInput, planListSchema, chainSchema, projectionSchema, eventSchema, lifecycleSchema, renewSchema } from './billing-plans.schemas.js';

type Row = RowDataPacket;
type Arg = string | number | null;
const str = (v: unknown) => String(v);
const nullable = (v:unknown) => v == null ? null : str(v);
const timestamp = (v:unknown) => v == null ? null : new Date(str(v).replace(" ","T")+(str(v).endsWith("Z")?"":"Z")).toISOString();
const invalid = (message:string):never => { throw new AppError(422,'VALIDATION_ERROR',message); };
const conflict = (message:string):never => { throw new AppError(409,'INVALID_STATUS',message); };
async function rows(c: PoolConnection, sql:string, args:Arg[]=[]):Promise<Row[]> {
  const [result] = await c.execute<Row[]>(sql,args);
  return result;
}
async function id(c:PoolConnection) {
  return str((await rows(c,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id);
}
async function lockedPlan(c:PoolConnection, planId:string, lock=true) {
  const row=(await rows(c,'SELECT * FROM billing_plans WHERE id=?'+(lock?' FOR UPDATE':''),[planId]))[0];
  if(!row) throw new AppError(404,'NOT_FOUND','Billing plan not found.');
  return row;
}
function version(p:Row, match:string|undefined) {
  if(match!==`"${p.version}"`) throw new AppError(412,'VERSION_CONFLICT','Refresh the billing plan before changing it.');
}
function schedule(p:Row):Schedule {
  return {anchorDate:str(p.anchor_date),frequency:p.frequency,billingTiming:p.billing_timing,endDate:nullable(p.end_date)};
}
function summary(p:Row) {
  const next=p.next_period_start ? periodAt(schedule(p),str(p.next_period_start)) : null;
  return {id:str(p.id),version:Number(p.version),customerId:str(p.customer_id),customerName:p.customer_name??null,
    name:p.name,contractRef:p.contract_ref,startDate:str(p.start_date),endDate:nullable(p.end_date),
    anchorDate:str(p.anchor_date),frequency:p.frequency,billingTiming:p.billing_timing,nextPeriodStart:nullable(p.next_period_start),
    nextBillDate:nullable(p.next_bill_date),nextPeriodEnd:next?.periodEnd??null,nextPeriodPartial:next?.partial??false,
    currency:p.currency,dueDays:Number(p.due_days),taxTreatment:p.tax_treatment,placeOfSupply:p.place_of_supply,
    bankAccountId:nullable(p.bank_account_id),status:p.status,active:p.status==='ACTIVE',
    predecessorPlanId:nullable(p.predecessor_plan_id),previousInvoiceReference:p.previous_invoice_reference,
    nextCycleFailed:Number(p.next_cycle_failed)===1,createdAt:timestamp(p.created_at),updatedAt:timestamp(p.updated_at)};
}
async function lines(c:PoolConnection,planId:string):Promise<PlanInput['lines']> {
  return (await rows(c,'SELECT * FROM billing_plan_lines WHERE billing_plan_id=? ORDER BY line_no',[planId])).map(l=>({
    serviceId:nullable(l.service_id),description:l.description,sacCode:l.sac_code,unit:l.unit,
    quantity:str(l.quantity),unitRate:str(l.unit_rate),discountAmount:str(l.discount_amount),taxRateId:nullable(l.tax_rate_id),
  }));
}
async function detail(c:PoolConnection,p:Row) {
  const [customer]=await rows(c,'SELECT name FROM customers WHERE id=?',[str(p.customer_id)]);
  const [failed]=await rows(c,"SELECT id FROM billing_cycles WHERE billing_plan_id=? AND period_start=? AND status='FAILED'",[str(p.id),nullable(p.next_period_start)]);
  const [successor]=await rows(c,'SELECT id FROM billing_plans WHERE predecessor_plan_id=?',[str(p.id)]);
  return {...summary({...p,customer_name:customer?.name,next_cycle_failed:failed?1:0} as Row),successorPlanId:successor?str(successor.id):null,lines:await lines(c,str(p.id))};
}
async function event(c:PoolConnection,planId:string,action:string,effectiveDate:string,reason:string,actor:Actor,related:string|null=null) {
  await c.execute('INSERT INTO billing_plan_events(billing_plan_id,action,effective_date,reason,actor_user_id,related_plan_id) VALUES(?,?,?,?,?,?)',[planId,action,effectiveDate,reason,actor.userId,related]);
  await c.execute('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,request_id,details) VALUES(?,?,?,?,?,NULL)',[actor.userId,'BILLING_PLAN_'+action,'BILLING_PLAN',planId,actor.requestId]);
}

/** Validate the template, not an invented FX quote or future tax calculation.
 * Invoice preparation revalidates every effective tax/service/customer at generation. */
async function validateReferences(c:PoolConnection,v:PlanInput) {
  const [customer]=await rows(c,'SELECT * FROM customers WHERE id=? AND is_active=1 FOR UPDATE',[v.customerId]);
  if(!customer||customer.currency!==v.currency) invalid('Active customer with matching currency required.');
  if(v.taxTreatment==='DOMESTIC'&&(customer.country_code!=='IN'||['SEZ','EXPORT'].includes(customer.gst_type)||!v.placeOfSupply||!stateCode(v.placeOfSupply)||stateCode(v.placeOfSupply)!==stateCode(str(customer.state_code)))) invalid('Domestic plan requires matching Indian customer and place of supply.');
  if(['LUT_WITHOUT_IGST','IGST_PAID'].includes(v.taxTreatment)&&(customer.gst_type!=='EXPORT'||customer.country_code==='IN')) invalid('Export plan requires an export customer.');
  if(v.bankAccountId&&!(await rows(c,'SELECT id FROM bank_accounts WHERE id=? FOR UPDATE',[v.bankAccountId])).length) invalid('Bank account not found.');
  for(const line of v.lines) {
    if(line.serviceId) {
      const [service]=await rows(c,'SELECT currency FROM services WHERE id=? AND is_active=1 FOR UPDATE',[line.serviceId]);
      if(!service||service.currency!==v.currency) invalid('Active service with matching currency required.');
    }
    if(line.taxRateId) {
      const [tax]=await rows(c,'SELECT treatment FROM tax_rates WHERE id=? AND is_active=1 FOR UPDATE',[line.taxRateId]);
      if(!tax||((tax.treatment==='NON_GST')!==(v.taxTreatment==='NON_GST'))) invalid('Missing, inactive or incompatible tax rate.');
    }
  }
}
async function replaceLines(c:PoolConnection,planId:string,v:PlanInput) {
  await c.execute('DELETE FROM billing_plan_lines WHERE billing_plan_id=?',[planId]);
  for(const [i,l] of v.lines.entries()) {
    await c.execute('INSERT INTO billing_plan_lines(billing_plan_id,line_no,service_id,description,sac_code,unit,quantity,unit_rate,discount_amount,tax_rate_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [planId,i+1,l.serviceId,l.description,l.sacCode,l.unit,l.quantity,l.unitRate,l.discountAmount,l.taxRateId]);
  }
}
const columns='customer_id,name,contract_ref,start_date,end_date,frequency,billing_timing,anchor_date,next_period_start,next_bill_date,next_period_partial,currency,due_days,tax_treatment,place_of_supply,bank_account_id,previous_invoice_reference';
function planValues(v:PlanInput):Arg[] {
  const first=periodAt({...v,anchorDate:v.startDate},v.startDate);
  return [v.customerId,v.name,v.contractRef,v.startDate,v.endDate,v.frequency,v.billingTiming,v.startDate,v.startDate,first.scheduledDate,first.partial?1:0,v.currency,v.dueDays,v.taxTreatment,v.placeOfSupply,v.bankAccountId,v.previousInvoiceReference];
}
async function insert(c:PoolConnection,v:PlanInput,actor:Actor,predecessor:string|null=null) {
  await validateReferences(c,v);
  await c.execute(`INSERT INTO billing_plans(${columns},status,predecessor_plan_id) VALUES(${Array(19).fill('?').join(',')})`,
    [...planValues(v),v.active?'ACTIVE':'PAUSED',predecessor]);
  const planId=await id(c);
  await replaceLines(c,planId,v);
  await event(c,planId,'CREATE',businessDate(),'Billing plan created.',actor,predecessor);
  return planId;
}
export const createPlan=(v:PlanInput,actor:Actor)=>withTransaction(async c=>detail(c,await lockedPlan(c,await insert(c,v,actor))));
export const getPlan=(planId:string)=>withTransaction(async c=>detail(c,await lockedPlan(c,planId,false)));
export const updatePlan=(planId:string,v:PlanInput,match:string|undefined,actor:Actor)=>withTransaction(async c=>{
  const p=await lockedPlan(c,planId);version(p,match);
  if(!['ACTIVE','PAUSED'].includes(p.status))conflict('Completed or renewed plans cannot be edited.');
  if(v.active!==(p.status==='ACTIVE'))conflict('Use pause/resume to change plan status.');
  const [history]=await rows(c,"SELECT id FROM billing_cycles WHERE billing_plan_id=? AND status='GENERATED' LIMIT 1",[planId]);
  if(history)conflict('Plan has generated invoices. Renew at the next ungenerated period to change the template.');
  if(p.predecessor_plan_id!=null&&(v.startDate!==str(p.start_date)||v.customerId!==str(p.customer_id)||v.currency!==p.currency))conflict('Renewed plan continuity is locked.');
  const [failed]=await rows(c,"SELECT id FROM billing_cycles WHERE billing_plan_id=? LIMIT 1",[planId]);
  if(failed&&(v.startDate!==str(p.start_date)||v.endDate!==nullable(p.end_date)||v.frequency!==p.frequency||v.billingTiming!==p.billing_timing||v.customerId!==str(p.customer_id)||v.currency!==p.currency))conflict('Failed cycle calendar/customer/currency is locked; correct its template and retry.');
  await validateReferences(c,v);
  await c.execute('UPDATE billing_plans SET '+columns.split(',').map(k=>k+'=?').join(',')+',version=version+1 WHERE id=?',[...planValues(v),planId]);
  await replaceLines(c,planId,v);
  await event(c,planId,'UPDATE',businessDate(),'Billing plan template updated.',actor);
  return detail(c,await lockedPlan(c,planId));
});
function page<T>(data:T[],totalRecords:number,q:{page:number;limit:number}) {
  const totalPages=Math.ceil(totalRecords/q.limit);
  return {data,meta:{pagination:{page:q.page,limit:q.limit,totalRecords,totalPages,hasNextPage:q.page<totalPages,hasPreviousPage:q.page>1}}};
}
export const listPlans=(q:z.infer<typeof planListSchema>)=>withTransaction(async c=>{
  const conditions=['1=1'],args:Arg[]=[];
  if(q.search){conditions.push('(LOCATE(?,p.name)>0 OR LOCATE(?,p.contract_ref)>0 OR LOCATE(?,customer.name)>0)');args.push(q.search,q.search,q.search);}
  for(const [column,value,operator] of [['p.customer_id',q.customerId,'='],['p.next_bill_date',q.dueFrom,'>='],['p.next_bill_date',q.dueTo,'<='],['p.status',q.status==='all'?undefined:q.status,'=']] as const) {
    if(value){conditions.push(column+operator+'?');args.push(value);}
  }
  const from=' FROM billing_plans p JOIN customers customer ON customer.id=p.customer_id WHERE '+conditions.join(' AND ');
  const total=Number((await rows(c,'SELECT COUNT(*) AS total'+from,args))[0].total);
  const result=await rows(c,
    "SELECT p.*,customer.name AS customer_name,EXISTS(SELECT 1 FROM billing_cycles b WHERE b.billing_plan_id=p.id AND b.period_start=p.next_period_start AND b.status='FAILED') AS next_cycle_failed"+
    from+' ORDER BY p.next_bill_date IS NULL,p.next_bill_date,p.id LIMIT ? OFFSET ?',[...args,q.limit,(q.page-1)*q.limit]);
  return page(result.map(summary),total,q);
});
export const changeStatus=(planId:string,active:boolean,v:z.infer<typeof lifecycleSchema>,match:string|undefined,actor:Actor)=>withTransaction(async c=>{
  const p=await lockedPlan(c,planId);version(p,match);
  if(v.effectiveDate!==businessDate())invalid('Pause and resume take effect today in the billing timezone.');
  if(p.status!==(active?'PAUSED':'ACTIVE'))conflict(active?'Only a paused plan can resume.':'Only an active plan can pause.');
  await c.execute('UPDATE billing_plans SET status=?,version=version+1 WHERE id=?',[active?'ACTIVE':'PAUSED',planId]);
  await event(c,planId,active?'RESUME':'PAUSE',v.effectiveDate,v.reason,actor);
  return detail(c,await lockedPlan(c,planId));
});
async function latestInvoice(c:PoolConnection,planId:string) {
  // Each successor can only be created from a plan with generated history.
  const [last]=await rows(c,"SELECT invoice_id FROM billing_cycles WHERE billing_plan_id=? AND status='GENERATED' ORDER BY period_start DESC LIMIT 1",[planId]);
  return last?str(last.invoice_id):null;
}
export const renewPlan=(planId:string,v:z.infer<typeof renewSchema>,match:string|undefined,actor:Actor)=>withTransaction(async c=>{
  const p=await lockedPlan(c,planId);version(p,match);
  if(p.status==='RENEWED')conflict('Plan already renewed.');
  if(!await latestInvoice(c,planId))conflict('Edit an unused plan instead of renewing it.');
  const next=nullable(p.next_period_start)??(p.end_date?addDays(str(p.end_date),1):null);
  if(!next||v.plan.startDate!==next||v.effectiveDate!==next)throw new AppError(422,'VALIDATION_ERROR','Renewal must begin at the first ungenerated period, or the day after the completed plan ends.');
  if(v.plan.customerId!==str(p.customer_id)||v.plan.currency!==p.currency)conflict('Renewal must retain the customer and currency.');
  // The predecessor keeps every generated invoice and any failed cycle record.
  // The successor starts at exactly the next ungenerated date; no gaps or duplicate coverage.
  const successorId=await insert(c,v.plan,actor,planId);
  await c.execute("UPDATE billing_plans SET status='RENEWED',end_date=?,next_period_start=NULL,next_bill_date=NULL,next_period_partial=0,version=version+1 WHERE id=?",[addDays(next,-1),planId]);
  await event(c,planId,'RENEW',next,v.reason,actor,successorId);
  return detail(c,await lockedPlan(c,successorId));
});
function cycle(r:Row) {
  return {id:str(r.id),billingPlanId:str(r.billing_plan_id),periodStart:str(r.period_start),periodEnd:str(r.period_end),
    scheduledDate:str(r.scheduled_date),invoiceId:nullable(r.invoice_id),invoiceNo:r.invoice_no??null,invoiceStatus:r.invoice_status??null,
    status:r.status,generatedAt:timestamp(r.generated_at),lastError:r.last_error};
}
export const listCycles=(planId:string,q:z.infer<typeof chainSchema>)=>withTransaction(async c=>{
  await lockedPlan(c,planId,false);
  const conditions=['b.billing_plan_id=?'],args:Arg[]=[planId];
  for(const [key,value,operator] of [['b.period_end',q.periodFrom,'>='],['b.period_start',q.periodTo,'<='],['i.status',q.invoiceStatus,'=']] as const)if(value){conditions.push(key+operator+'?');args.push(value);}
  const from=' FROM billing_cycles b LEFT JOIN invoices i ON i.id=b.invoice_id WHERE '+conditions.join(' AND ');
  const total=Number((await rows(c,'SELECT COUNT(*) AS total'+from,args))[0].total);
  return page((await rows(c,'SELECT b.*,i.status AS invoice_status,i.invoice_no'+from+' ORDER BY b.period_start DESC LIMIT ? OFFSET ?',[...args,q.limit,(q.page-1)*q.limit])).map(cycle),total,q);
});
/** Project ungenerated periods without writing rows or moving the real cursor. */
export const projectSchedule=(planId:string,q:z.infer<typeof projectionSchema>,today=businessDate())=>withTransaction(async c=>{
  const p=await lockedPlan(c,planId,false);
  const oldest=nullable(p.next_period_start);
  if(!oldest)return {periods:[],nextCursor:null};
  const through=q.through??addDays(today,90);
  let cursor:string|null=q.cursor??oldest;
  if(cursor<oldest)invalid('Schedule cursor precedes the next ungenerated period.');
  try{periodAt(schedule(p),cursor);}catch{invalid('Schedule cursor is not a valid ungenerated period boundary.');}
  const periods=[];
  while(cursor&&periods.length<q.limit){
    const period=periodAt(schedule(p),cursor);
    if(period.scheduledDate>through)break;
    periods.push({...period,due:period.scheduledDate<=today,canGenerate:p.status==='ACTIVE'&&cursor===oldest&&period.scheduledDate<=today,requiresReview:p.currency!=='INR'||period.partial});
    cursor=period.nextPeriodStart;
  }
  if(cursor&&periodAt(schedule(p),cursor).scheduledDate>through)cursor=null;
  return {periods,nextCursor:cursor};
});
export const listEvents=(planId:string,q:z.infer<typeof eventSchema>)=>withTransaction(async c=>{
  await lockedPlan(c,planId,false);
  const total=Number((await rows(c,'SELECT COUNT(*) AS total FROM billing_plan_events WHERE billing_plan_id=?',[planId]))[0].total);
  const events=await rows(c,'SELECT * FROM billing_plan_events WHERE billing_plan_id=? ORDER BY id DESC LIMIT ? OFFSET ?',[planId,q.limit,(q.page-1)*q.limit]);
  return page(events.map(e=>({id:str(e.id),action:e.action,effectiveDate:str(e.effective_date),reason:e.reason,actorUserId:nullable(e.actor_user_id),relatedPlanId:nullable(e.related_plan_id),createdAt:timestamp(e.created_at)})),total,q);
});

/** Plan row lock is the serialization point; one transaction for draft + cycle + cursor.
 * Retain safe validation failures via savepoint. Unexpected DB/commit failures roll back
 * the entire transaction; do not retry automatically within a transaction. */
export async function generateCycle(planId:string,v:GenerateInput,match:string|undefined,actor:Actor,automatic=false,today=businessDate()) {
  const result=await withTransaction(async c=>{
    const p=await lockedPlan(c,planId);
    const [existing]=await rows(c,"SELECT b.*,i.status AS invoice_status,i.invoice_no FROM billing_cycles b LEFT JOIN invoices i ON i.id=b.invoice_id WHERE b.billing_plan_id=? AND b.period_start=? FOR UPDATE",[planId,v.periodStart]);
    if(existing?.status==='GENERATED')return {kind:'success' as const,created:false,data:cycle(existing)};
    version(p,match);
    if(p.status!=='ACTIVE'||p.next_period_start!==v.periodStart)conflict('Only the next ungenerated period of an active plan can be generated.');
    const period=periodAt(schedule(p),str(p.next_period_start));
    if(period.scheduledDate>today)conflict('Billing period is not due.');
    if(automatic&&(existing||p.currency!=='INR'||period.partial))return {kind:'skipped' as const};
    if(period.partial&&!v.confirmPartialFullRate)invalid('Partial final period requires explicit full-rate confirmation; automatic proration is not supported.');
    const d=draftSchema.safeParse({
      customerId:str(p.customer_id),documentType:'BILLING_PERIOD',invoiceDate:today,dueDate:addDays(today,Number(p.due_days)),
      poReference:p.contract_ref,periodStart:period.periodStart,periodEnd:period.periodEnd,currency:p.currency,
      fxRate:v.fxRate,fxRateDate:v.fxRateDate,placeOfSupply:p.place_of_supply,taxTreatment:p.tax_treatment,
      bankAccountId:nullable(p.bank_account_id),notes:null,terms:null,lines:await lines(c,planId),
    });
    if(!d.success)invalid('Invalid draft generation inputs; foreign currency requires a current manually supplied rate and date.');
    const source=await latestInvoice(c,planId)??(p.predecessor_plan_id?await latestInvoice(c,str(p.predecessor_plan_id)):null);
    await c.query('SAVEPOINT recurring_draft');
    let draft: Awaited<ReturnType<typeof saveDraftInTransaction>>;
    try {
      draft=await saveDraftInTransaction(c,d.data!,null,undefined,actor,{billingPlanId:planId,sourceInvoiceId:source});
    } catch(e) {
      if(!(e instanceof AppError)||![409,422].includes(e.statusCode))throw e;
      await c.query('ROLLBACK TO SAVEPOINT recurring_draft');
      const message=('Invoice preparation failed ('+e.code+'): '+e.message).slice(0,250);
      await c.execute("INSERT INTO billing_cycles(billing_plan_id,period_start,period_end,scheduled_date,status,last_error) VALUES(?,?,?,?,'FAILED',?) ON DUPLICATE KEY UPDATE status='FAILED',last_error=VALUES(last_error)",[planId,period.periodStart,period.periodEnd,period.scheduledDate,message]);
      return {kind:'failure' as const,message};
    }
    await c.query('RELEASE SAVEPOINT recurring_draft');
    await c.execute("INSERT INTO billing_cycles(billing_plan_id,period_start,period_end,scheduled_date,invoice_id,status,generated_at) VALUES(?,?,?,?,?,'GENERATED',CURRENT_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE invoice_id=VALUES(invoice_id),status='GENERATED',generated_at=CURRENT_TIMESTAMP(3),last_error=NULL",[planId,period.periodStart,period.periodEnd,period.scheduledDate,draft.id]);
    const next=period.nextPeriodStart;
    const nextPeriod=next?periodAt(schedule(p),next):null;
    await c.execute('UPDATE billing_plans SET next_period_start=?,next_bill_date=?,next_period_partial=?,status=?,version=version+1 WHERE id=?',[next,nextPeriod?.scheduledDate??null,nextPeriod?.partial?1:0,next?'ACTIVE':'COMPLETED',planId]);
    if(!next)await event(c,planId,'COMPLETE',today,'Final billing period generated.',actor);
    const [generated]=await rows(c,'SELECT b.*,i.status AS invoice_status,i.invoice_no FROM billing_cycles b JOIN invoices i ON i.id=b.invoice_id WHERE b.billing_plan_id=? AND b.period_start=?',[planId,period.periodStart]);
    return {kind:'success' as const,created:true,data:cycle(generated)};
  });
  if(result.kind==='failure')throw new AppError(409,'INVALID_STATUS',result.message);
  return result;
}

/** Bounded, fair due-plan scan. Skip failed, partial and FX cycles; show them
 * in the upcoming list for explicit review. Locks and generation validation
 * still apply when multiple server instances run this poll. */
export const automaticCandidates=(today:string)=>withTransaction(async c=>
  (await rows(c,"SELECT p.* FROM billing_plans p WHERE p.status='ACTIVE' AND p.currency='INR' AND p.next_period_partial=0 AND p.next_bill_date<=? AND NOT EXISTS (SELECT 1 FROM billing_cycles b WHERE b.billing_plan_id=p.id AND b.period_start=p.next_period_start AND b.status='FAILED') ORDER BY p.next_bill_date,p.id LIMIT 20",[today])).map(p=>({id:str(p.id),version:Number(p.version),periodStart:str(p.next_period_start)})));
