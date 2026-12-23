/** Existing isolated TEST database only. Never execute on development/production. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {getEnvironment,getDatabaseConfig} from '../../src/config/env.js';
const config=getDatabaseConfig();
if(getEnvironment()!=='test'||config.database!=='olive_billing_test'||config.host!=='127.0.0.1'||config.port!==3307||config.user!=='olive_billing_test_app')throw new Error('Refusing to run outside established TEST environment.');
const chunks:Buffer[]=[];for await(const chunk of process.stdin)chunks.push(Buffer.from(chunk));
let password=Buffer.from(Buffer.concat(chunks).toString('ascii').trim(),'base64').toString('utf8');
if(!password)throw new Error('Missing TEST login password.');
const {default:app}=await import('../../src/app.js');
const {pool}=await import('../../src/database/pool.js');
const agent=request.agent(app),base='/api/v1',suffix=randomUUID().slice(0,12);
let csrf='',loggedIn=false,step='login',invoiceId='',customerId='',taxId='',issued=false,cancelled=false;
const exact=(r:request.Response,status:number)=>{if(r.status!==status)throw new Error('Expected HTTP '+status+', received '+r.status+' (request ID '+(r.headers['x-request-id']??'unknown')+')');return r.body.data;};
const get=async(path:string)=>exact(await agent.get(base+path),200);
const post=async(path:string,body:object,status=200,etag?:string)=>{let req=agent.post(base+path).set('X-CSRF-Token',csrf);if(etag)req=req.set('If-Match',etag);return exact(await req.send(body),status);};
try{
 csrf=(await get('/auth/csrf-token')).csrfToken;
 await post('/auth/login',{email:'integration.test@olive-billing.invalid',password});password='';loggedIn=true;csrf=(await get('/auth/csrf-token')).csrfToken;
 console.log('PASS - TEST authentication');
 step='settings prerequisites';
 const {company}=await get('/settings/company'),{billing}=await get('/settings/billing'),{tax}=await get('/settings/tax'),{banks}=await get('/settings/banks');
 const now=new Date().toISOString().slice(0,10);
 const year=Number(now.slice(0,4))-(Number(now.slice(5,7))<4?1:0),fy=year+'-'+String(year+1).slice(-2);
 if(!company||!billing||billing.financialYear!==fy||!tax||tax.irnApplicability!=='NOT_APPLICABLE'||!banks.some((b:any)=>b.isDefault))throw new Error('TEST company, current FY billing series, confirmed NOT_APPLICABLE IRN and default bank required. Do not alter real settings just for this verifier.');
 const bank=banks.find((b:any)=>b.isDefault);
 console.log('PASS - TEST settings prerequisites');
 step='synthetic masters';
 const customer=await post('/masters/customers',{name:'P01-PKG-TEST-'+suffix,contact:null,email:'test@example.invalid',phone:null,address:'Synthetic TEST address',country:'IN',state:'Maharashtra',pin:'411001',gstin:null,gstType:'UNREGISTERED',currency:'INR',dueDays:30},201);
 customerId=customer.id;
 const rate=await post('/masters/tax-rates',{name:'P01-PKG-TEST-'+suffix,treatment:'NON_GST',gstPercent:'0',effectiveFrom:now,effectiveTo:null},201);taxId=rate.id;
 const body={customerId,documentType:'ONE_TIME',invoiceDate:now,dueDate:now,poReference:'TEST-'+suffix,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:'Maharashtra',taxTreatment:'NON_GST',bankAccountId:bank.id,notes:'Synthetic TEST fixture — not for real billing',terms:null,lines:[{serviceId:null,description:'Synthetic verification service',sacCode:null,unit:'Hour',quantity:'2',unitRate:'100',discountAmount:'10',taxRateId:taxId}]};
 step='preview/draft';
 assert.equal((await post('/invoices/preview',body)).totals.grandTotal,'190.00');
 const d=await post('/invoices',body,201);invoiceId=d.id;console.log('TEST invoice fixture ID: '+invoiceId);
 assert.equal(d.invoiceNo,null);assert.equal(d.totals.grandTotal,'190.00');
 assert.equal((await get('/invoices/'+invoiceId)).lines.length,1);
 const updated=exact(await agent.put(base+'/invoices/'+invoiceId).set('X-CSRF-Token',csrf).set('If-Match','"'+d.version+'"').send({...body,notes:'Updated synthetic TEST fixture'}),200);
 exact(await agent.put(base+'/invoices/'+invoiceId).set('X-CSRF-Token',csrf).set('If-Match','"'+d.version+'"').send(body),412);
 const search=await get('/invoices?search=TEST-'+suffix);assert.ok(search.some((v:any)=>v.id===invoiceId));
 console.log('PASS - preview, draft persistence, update, stale version, list');
 step='issue';
 const etag='"'+updated.version+'"';
 const first=await post('/invoices/'+invoiceId+'/issue',{},200,etag);issued=true;
 const again=await post('/invoices/'+invoiceId+'/issue',{},200,etag);
 assert.equal(first.status,'ISSUED');assert.equal(first.invoiceNo,again.invoiceNo);assert.ok(first.invoiceNo.length<=16);
 exact(await agent.put(base+'/invoices/'+invoiceId).set('X-CSRF-Token',csrf).set('If-Match','"'+first.version+'"').send(body),409);
 console.log('PASS - issuance, idempotency, immutable draft');
 step='PDF';
 const pdf=await agent.get(base+'/invoices/'+invoiceId+'/pdf');assert.equal(pdf.status,200);assert.equal(Buffer.from(pdf.body).subarray(0,5).toString(),'%PDF-');
 const generated=await post('/invoices/'+invoiceId+'/pdf',{});assert.match(generated.sha256,/^[a-f0-9]{64}$/);
 console.log('PASS - private persisted PDF');
 const recipient=process.env.PACKAGE01_TEST_RECIPIENT?.trim();
 if(recipient){
  step='SMTP';const payload={deliveryKey:randomUUID(),to:recipient,cc:[],subject:'Olive Billing TEST invoice',message:'Authorized synthetic TEST attachment, not a real invoice.'};
  const sent=await post('/invoices/'+invoiceId+'/emails',payload);assert.equal(sent.status,'SENT');
  assert.equal((await post('/invoices/'+invoiceId+'/emails',payload)).status,'SENT');
  assert.equal((await get('/invoices/'+invoiceId+'/emails')).filter((e:any)=>e.deliveryKey===payload.deliveryKey).length,1);
  console.log('PASS - real TEST SMTP attachment, delivery history and deduplication');
 }else console.log('SKIP - no authorized SMTP mailbox provided');
 step='cancel';const c=await post('/invoices/'+invoiceId+'/cancel',{reason:'Synthetic TEST acceptance fixture completed',cancellationReference:null},200,'"'+first.version+'"');cancelled=true;assert.equal(c.status,'CANCELLED');assert.equal(c.invoiceNo,first.invoiceNo);exact(await agent.get(base+'/invoices/'+invoiceId+'/pdf'),409);
 console.log('PASS - cancellation retains number and blocks final release');
 console.log('Package01 TEST non-IRN workflow passed. Applicable IRN requires separate approved IRP fixture and key.');
}catch(e){console.error('FAIL - '+step+': '+(e instanceof Error&&(/^(Expected HTTP|TEST company)/.test(e.message))?e.message:'Assertion or operation failed.'));process.exitCode=1;}
finally{
 password='';
 if(issued&&!cancelled)console.error('Retained issued TEST fixture '+invoiceId+'; review before cleanup. No automatic number reuse.');
 if(loggedIn){
  for(const [kind,id] of [['tax-rates',taxId],['customers',customerId]])if(id){
   try{exact(await agent.patch(base+'/masters/'+kind+'/'+id+'/status').set('X-CSRF-Token',csrf).send({active:false}),200);}catch{console.error('TEST fixture deactivation failed: '+kind+'/'+id);process.exitCode=1;}
  }
  try{await post('/auth/logout',{});}catch{console.error('TEST logout failed');process.exitCode=1;}
 }
 await pool.end();
}
