/** Run via verify-test.ps1 only. Synthetic fixture IDs are retained; no issuance/email. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {getDatabaseConfig,getEnvironment} from '../../src/config/env.js';
import {businessDate,addDays,periodAt} from '../../src/modules/billing-plans/schedule.js';

const cfg=getDatabaseConfig();
if(getEnvironment()!=='test'||cfg.host!=='127.0.0.1'||cfg.port!==3307||cfg.database!=='olive_billing_test'||cfg.user!=='olive_billing_test_app')
  throw new Error('Refusing to run outside the established Olive Billing TEST runtime account.');
const chunks:Buffer[]=[];for await(const chunk of process.stdin)chunks.push(Buffer.from(chunk));
let password=Buffer.from(Buffer.concat(chunks).toString('ascii').trim(),'base64').toString('utf8');
if(!password)throw new Error('Missing TEST password.');
const {default:app}=await import('../../src/app.js');
const {pool}=await import('../../src/database/pool.js');
const {generateCycle}=await import('../../src/modules/billing-plans/billing-plans.repository.js');
const agent=request.agent(app),base='/api/v1',suffix=randomUUID().slice(0,12),today=businessDate();
const firstDate=new Date(today.slice(0,7)+'-01T00:00:00Z');
firstDate.setUTCMonth(firstDate.getUTCMonth()-2);
const start=firstDate.toISOString().slice(0,10);
const planIds:string[]=[];
let customerId='',taxId='',csrf='',loggedIn=false,step='authentication';
const exact=(r:request.Response,status:number)=>{
  if(r.status!==status)throw new Error('Expected HTTP '+status+', received '+r.status+' (request ID '+(r.headers['x-request-id']??'unknown')+')');
  assert.equal(r.body.success,status<400);return r.body.data;
};
const path=(p:string)=>base+p;
const get=async(p:string)=>exact(await agent.get(path(p)),200);
const tag=(v:{version:number})=>'"'+v.version+'"';
const postReq=(p:string,b:object,etag?:string)=>{let r=agent.post(path(p)).set('X-CSRF-Token',csrf);if(etag)r=r.set('If-Match',etag);return r.send(b);};
const post=async(p:string,b:object,status=200,etag?:string)=>exact(await postReq(p,b,etag),status);
const put=async(p:string,b:object,status:number,etag:string)=>exact(await agent.put(path(p)).set('X-CSRF-Token',csrf).set('If-Match',etag).send(b),status);
const masterStatus=async(kind:string,id:string,active:boolean)=>exact(await agent.patch(path('/masters/'+kind+'/'+id+'/status')).set('X-CSRF-Token',csrf).send({active}),200);
const action={effectiveDate:today,reason:'Synthetic TEST lifecycle verification'};
try{
  exact(await request(app).get(path('/billing-plans')),401);
  exact(await request(app).get(path('/ready')),200);
  csrf=(await get('/auth/csrf-token')).csrfToken;
  await post('/auth/login',{email:'integration.test@olive-billing.invalid',password});password='';loggedIn=true;
  csrf=(await get('/auth/csrf-token')).csrfToken;
  console.log('PASS - TEST authentication, readiness and protected plan routes');

  step='synthetic masters';
  const customer=await post('/masters/customers',{name:'PKG02-TEST-'+suffix,contact:null,email:'test@example.invalid',phone:null,address:'Synthetic TEST address',country:'IN',state:'Maharashtra',pin:'411001',gstin:null,gstType:'UNREGISTERED',currency:'INR',dueDays:30},201);customerId=customer.id;
  const tax=await post('/masters/tax-rates',{name:'PKG02-TEST-'+suffix,treatment:'NON_GST',gstPercent:'0',effectiveFrom:start,effectiveTo:null},201);taxId=tax.id;
  const input={active:true,customerId,name:'PKG02-TEST-'+suffix,contractRef:'TEST-'+suffix,startDate:start,endDate:null,frequency:'MONTHLY',billingTiming:'ADVANCE',currency:'INR',dueDays:30,taxTreatment:'NON_GST',placeOfSupply:null,bankAccountId:null,previousInvoiceReference:null,lines:[{serviceId:null,description:'Synthetic TEST recurring support',sacCode:null,unit:'Month',quantity:'2',unitRate:'100',discountAmount:'10',taxRateId:taxId}]};

  step='plan CRUD and lifecycle';
  exact(await agent.post(path('/billing-plans')).send(input),403);
  await post('/billing-plans',{...input,dueDays:-1},422);
  let plan=await post('/billing-plans',input,201);planIds.push(plan.id);
  const basePlan='/billing-plans/'+plan.id;
  assert.equal(plan.nextPeriodStart,start);assert.equal(plan.nextBillDate,start);assert.equal(plan.lines.length,1);
  const projected=await get(basePlan+'/schedule?through='+today);assert.equal(projected.periods[0].periodStart,start);assert.ok(projected.periods.length>=2);
  const updated={...input,name:input.name+'-UPDATED'};
  plan=await put(basePlan,updated,200,tag(plan));
  await put(basePlan,input,412,'"1"');
  assert.equal((await get(basePlan)).name,updated.name);
  assert.ok((await get('/billing-plans?search='+suffix)).some((r:any)=>r.id===plan.id));
  assert.ok((await get('/billing-plans/upcoming?search='+suffix)).some((r:any)=>r.id===plan.id));
  plan=await post(basePlan+'/pause',action,200,tag(plan));
  await post(basePlan+'/generate',{periodStart:start},409,tag(plan));
  plan=await post(basePlan+'/resume',action,200,tag(plan));
  assert.equal(plan.nextPeriodStart,start);
  console.log('PASS - plan validation, persistence, update, list, stale-version, pause/resume');

  step='failed cycle and retry';
  const gen={periodStart:start};
  await masterStatus('tax-rates',taxId,false);
  await post(basePlan+'/generate',gen,409,tag(plan));
  const failed=await get(basePlan+'/cycles');
  assert.equal(failed.length,1);assert.equal(failed[0].status,'FAILED');assert.equal(failed[0].invoiceId,null);
  assert.equal((await get(basePlan)).nextPeriodStart,start);
  await masterStatus('tax-rates',taxId,true);
  // Simultaneous requests with identical period and version. Both must point
  // to the same invoice; one creates and one replays.
  const results=await Promise.all([postReq(basePlan+'/generate',gen,tag(plan)),postReq(basePlan+'/generate',gen,tag(plan))]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,201]);
  const first=results[0].body.data;assert.equal(first.invoiceId,results[1].body.data.invoiceId);
  const invoice=await get('/invoices/'+first.invoiceId);
  assert.equal(invoice.status,'DRAFT');assert.equal(invoice.invoiceNo,null);assert.equal(invoice.billingPlanId,plan.id);assert.equal(invoice.totals.grandTotal,'190.00');
  assert.equal((await get(basePlan+'/cycles')).length,1);
  plan=await get(basePlan);
  assert.equal(plan.nextPeriodStart,periodAt({anchorDate:start,endDate:null,frequency:'MONTHLY',billingTiming:'ADVANCE'},start).nextPeriodStart);
  await put(basePlan,updated,409,tag(plan));
  console.log('PASS - failed-cycle retention, recovery, simultaneous generation, draft totals and single cursor advance');

  step='automatic generation and invoice chain';
  const second=await generateCycle(plan.id,{periodStart:plan.nextPeriodStart,fxRate:null,fxRateDate:null,confirmPartialFullRate:false},tag(plan),{userId:null,requestId:randomUUID()},true,today);
  assert.equal(second.kind,'success');
  if(second.kind!=='success')throw new Error('Second cycle was not generated');
  const nextInvoice=await get('/invoices/'+second.data.invoiceId);
  assert.equal(nextInvoice.sourceInvoiceId,first.invoiceId);assert.equal(nextInvoice.invoiceNo,null);assert.equal(nextInvoice.status,'DRAFT');
  assert.equal((await get(basePlan+'/cycles')).length,2);
  plan=await get(basePlan);
  console.log('PASS - automatic generation path for one targeted plan and linked invoice history');

  step='renewal and partial period';
  const renewalDate=plan.nextPeriodStart;
  const renewal={...updated,startDate:renewalDate,endDate:addDays(renewalDate,5),lines:[{...input.lines[0],unitRate:'125'}]};
  const successor=await post(basePlan+'/renew',{effectiveDate:renewalDate,reason:'Synthetic TEST rate renewal',plan:renewal},201,tag(plan));
  planIds.push(successor.id);
  const old=await get(basePlan);
  assert.equal(old.status,'RENEWED');assert.equal(old.endDate,addDays(renewalDate,-1));assert.equal(old.successorPlanId,successor.id);
  assert.equal(successor.predecessorPlanId,plan.id);
  const rbase='/billing-plans/'+successor.id;
  await post(rbase+'/generate',{periodStart:renewalDate},422,tag(successor));
  const final=await post(rbase+'/generate',{periodStart:renewalDate,confirmPartialFullRate:true},201,tag(successor));
  const lastInvoice=await get('/invoices/'+final.invoiceId);
  assert.equal(lastInvoice.sourceInvoiceId,nextInvoice.id);assert.equal(lastInvoice.invoiceNo,null);assert.equal(lastInvoice.totals.grandTotal,'240.00');
  assert.equal((await get(rbase)).status,'COMPLETED');assert.ok((await get(basePlan+'/events')).some((e:any)=>e.action==='RENEW'));
  assert.equal((await get('/invoices/'+first.invoiceId)).totals.grandTotal,'190.00');
  console.log('PASS - contiguous renewal, new rates, manual partial review, completion and historical integrity');

  step='one-time duplicate';
  const body={customerId,documentType:'ONE_TIME',invoiceDate:today,dueDate:today,poReference:'TEST-'+suffix,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:null,taxTreatment:'NON_GST',bankAccountId:null,notes:'Synthetic TEST draft only',terms:null,lines:input.lines};
  const original=await post('/invoices',body,201);
  const duplicate=await post('/invoices/'+original.id+'/duplicate',{invoiceDate:today,dueDate:addDays(today,10),fxRate:null,fxRateDate:null},201);
  assert.notEqual(original.id,duplicate.id);assert.equal(duplicate.sourceInvoiceId,original.id);assert.equal(duplicate.billingPlanId,null);assert.equal(duplicate.invoiceNo,null);
  await post('/invoices/'+first.invoiceId+'/duplicate',{invoiceDate:today,dueDate:today,fxRate:null,fxRateDate:null},409);
  console.log('PASS - one-time draft duplication and recurring duplicate protection');
}catch(e){console.error('FAIL - '+step+': '+(e instanceof Error&&e.message.startsWith('Expected HTTP')?e.message:'Assertion or operation failed.'));process.exitCode=1;}
finally{
  password='';
  if(loggedIn){
    for(const id of planIds.reverse()){
      try{const p=await get('/billing-plans/'+id);if(p.status==='ACTIVE')await post('/billing-plans/'+id+'/pause',action,200,tag(p));}
      catch{console.error('TEST plan could not be paused: '+id);process.exitCode=1;}
    }
    for(const [kind,id] of [['tax-rates',taxId],['customers',customerId]])if(id){
      try{await masterStatus(kind,id,false);}catch{console.error('TEST master deactivation failed: '+kind+'/'+id);process.exitCode=1;}
    }
    try{await post('/auth/logout',{});}catch{console.error('TEST logout failed');process.exitCode=1;}
  }
  await pool.end();
  console.log('Synthetic fixture plans and drafts retained for audit; never issue them.');
  if(!process.exitCode)console.log('PACKAGE02 TEST VERIFICATION PASSED - no invoice numbers allocated, no email sent.');
}
