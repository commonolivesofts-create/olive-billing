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
 const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const year=Number(now.slice(0,4))-(Number(now.slice(5,7))<4?1:0),fy=year+'-'+String(year+1).slice(-2);
 if(!company||!billing||billing.financialYear!==fy||!tax||tax.irnApplicability!=='NOT_APPLICABLE'||!banks.some((b:any)=>b.isDefault))throw new Error('TEST company, current FY billing series, confirmed NOT_APPLICABLE IRN and default bank required. Do not alter real settings just for this verifier.');
 const bank=banks.find((b:any)=>b.isDefault);
 console.log('PASS - TEST settings prerequisites');
 step='synthetic masters';
 const customer=await post('/masters/customers',{name:'P03-PKG-TEST-'+suffix,contact:null,email:'test@example.invalid',phone:null,address:'Synthetic TEST address',country:'IN',state:'Maharashtra',pin:'411001',gstin:null,gstType:'UNREGISTERED',currency:'INR',dueDays:30},201);
 customerId=customer.id;
 const rate=await post('/masters/tax-rates',{name:'P03-PKG-TEST-'+suffix,treatment:'NON_GST',gstPercent:'0',effectiveFrom:now,effectiveTo:null},201);taxId=rate.id;
 const body={customerId,documentType:'ONE_TIME',invoiceDate:now,dueDate:now,poReference:'TEST-'+suffix,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:'Maharashtra',taxTreatment:'NON_GST',bankAccountId:bank.id,notes:'Synthetic TEST fixture — not for real billing',terms:null,lines:[{serviceId:null,description:'Synthetic verification service',sacCode:null,unit:'Hour',quantity:'2',unitRate:'100',discountAmount:'10',taxRateId:taxId}]};

 step='synthetic invoice';const d=await post('/invoices',body,201);invoiceId=d.id;
 const first=await post('/invoices/'+invoiceId+'/issue',{},200,'"'+d.version+'"');issued=true;
 assert.equal(first.status,'ISSUED');assert.equal(first.balance,'190.00');
 const path='/invoices/'+invoiceId;
 console.log('TEST invoice fixture ID: '+invoiceId);
 step='payment';
 const receipt={requestKey:randomUUID(),receiptDate:now,receivedAmount:'50',tdsAmount:'10',receivedInr:null,paymentMode:'BANK_TRANSFER',reference:'Synthetic TDS evidence',notes:'TEST only'};
 const payment=await post(path+'/payments',receipt,201);assert.equal(payment.settlement.balance,'130.00');
 assert.equal((await post(path+'/payments',receipt,201)).payment.id,payment.payment.id);
 await post(path+'/payments',{...receipt,requestKey:randomUUID(),receivedAmount:'200'},409);
 assert.equal((await get(path)).paymentStatus,'PARTIAL');
 console.log('PASS - partial receipt, TDS, idempotency, outstanding and overpayment guard');
 step='credit note';
 const correction={type:'CREDIT',noteDate:now,reason:'Synthetic TEST adjustment',lines:[{invoiceLineId:first.lines[0].id,quantity:null,taxableAmount:'20',adjustTax:true}]};
 const preview=await post(path+'/notes/preview',correction);assert.equal(preview.total,'20.00');
 const credit=await post(path+'/notes',correction,201);
 const issuedCredit=await post(path+'/notes/'+credit.id+'/issue',{},200,'"'+credit.version+'"');
 assert.equal(issuedCredit.status,'ISSUED');assert.equal((await get(path)).balance,'110.00');
 assert.equal((await post(path+'/notes/'+credit.id+'/issue',{},200,'"'+credit.version+'"')).noteNo,issuedCredit.noteNo);
 const pdf=await agent.get(base+path+'/notes/'+credit.id+'/pdf');assert.equal(pdf.status,200);assert.equal(Buffer.from(pdf.body).subarray(0,5).toString(),'%PDF-');
 console.log('PASS - credit note preview, numbering, immutable PDF and balance');
 step='debit note';
 const debit=await post(path+'/notes',{...correction,type:'DEBIT',lines:[{...correction.lines[0],taxableAmount:'30'}]},201);
 const issuedDebit=await post(path+'/notes/'+debit.id+'/issue',{},200,'"'+debit.version+'"');
 assert.equal(issuedDebit.status,'ISSUED');assert.notEqual(issuedDebit.noteNo,issuedCredit.noteNo);
 assert.equal((await get(path)).balance,'140.00');assert.equal((await get(path+'/notes')).length,2);
 await post(path+'/cancel',{reason:'Synthetic guard',cancellationReference:null},409,'"'+first.version+'"');
 console.log('PASS - debit note, separate numbering, history and invoice cancellation guard');
 step='reversal';
 const reversed=await post(path+'/payments/'+payment.payment.id+'/reverse',{reversalDate:now,reason:'Synthetic reversal'});
 assert.equal(reversed.settlement.balance,'200.00');assert.equal(reversed.payment.status,'REVERSED');
 const final=await post(path+'/payments',{...receipt,requestKey:randomUUID(),receivedAmount:'200',tdsAmount:'0',reference:null},201);
 assert.equal(final.settlement.balance,'0.00');assert.equal((await get(path)).paymentStatus,'PAID');
 await post(path+'/payments',{...receipt,requestKey:randomUUID(),receivedAmount:'1',tdsAmount:'0'},409);
 assert.equal((await get(path+'/payments')).payments.length,2);
 console.log('PASS - reversal history and full settlement');
 console.log('PACKAGE03 TEST NON-IRN VERIFICATION PASSED. No email sent; fixtures and numbering retained.');
}catch(e){console.error('FAIL - '+step+': '+(e instanceof Error&&(/^(Expected HTTP|TEST company)/.test(e.message))?e.message:'Assertion or operation failed.'));process.exitCode=1;}
finally{
 password='';
 if(issued)console.error('Retained issued TEST fixture '+invoiceId+'; retained for audit; never send or issue again.');
 if(loggedIn){
  for(const [kind,id] of [['tax-rates',taxId],['customers',customerId]])if(id){
   try{exact(await agent.patch(base+'/masters/'+kind+'/'+id+'/status').set('X-CSRF-Token',csrf).send({active:false}),200);}catch{console.error('TEST fixture deactivation failed: '+kind+'/'+id);process.exitCode=1;}
  }
  try{await post('/auth/logout',{});}catch{console.error('TEST logout failed');process.exitCode=1;}
 }
 await pool.end();
}
