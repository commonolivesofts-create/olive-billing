/** Owner-approved TEST only. Reuses retained Package 03 fixtures; no business mutations. */
import assert from 'node:assert/strict';
import request from 'supertest';
import type { RowDataPacket } from 'mysql2/promise';
import { getDatabaseConfig, getEnvironment } from '../../src/config/env.js';

const cfg = getDatabaseConfig();
if (getEnvironment() !== 'test' || cfg.database !== 'olive_billing_test' ||
    cfg.host !== '127.0.0.1' || cfg.port !== 3307 || cfg.user !== 'olive_billing_test_app')
  throw new Error('Refusing to run outside the established TEST database and runtime account.');
const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
let password = Buffer.from(Buffer.concat(chunks).toString('ascii').trim(), 'base64').toString('utf8');
if (!password) throw new Error('Missing TEST login password.');
const { default: app } = await import('../../src/app.js');
const { pool } = await import('../../src/database/pool.js');
const agent = request.agent(app), base = '/api/v1';
let csrf = '', loggedIn = false, step = 'authenticate';
const exact = (r: request.Response, status: number) => {
  if (r.status !== status) throw new Error('Expected HTTP '+status+', received '+r.status+' (request ID '+(r.headers['x-request-id']??'unknown')+')');
  return r.body.data;
};
const get = async (path: string) => exact(await agent.get(base+path),200);
const post = async (path: string, body: object) => exact(await agent.post(base+path).set('X-CSRF-Token',csrf).send(body),200);
// Independent cent arithmetic: the verifier never imports Package 04's reporting helpers.
function units(value: unknown): bigint {
  const s=String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) throw new Error('Invalid stored TEST amount.');
  const [w,f='']=s.split('.');return BigInt(w)*100n+BigInt(f.padEnd(2,'0'));
}
const decimal=(n:bigint)=> (n<0n?'-':'')+(n<0n?-n:n)/100n+'.'+String((n<0n?-n:n)%100n).padStart(2,'0');
try {
  for (const route of ['/reports/dashboard','/reports/customer-history','/reports/customer-history/export'])
    exact(await request(app).get(base+route),401);
  csrf=(await get('/auth/csrf-token')).csrfToken;
  await post('/auth/login',{email:'integration.test@olive-billing.invalid',password});
  password='';loggedIn=true;csrf=(await get('/auth/csrf-token')).csrfToken;
  console.log('PASS - authentication and protected reports');
  step='load retained synthetic TEST fixture';
  const c=await pool.getConnection();
  let invoices:RowDataPacket[]=[],payments:RowDataPacket[]=[],notes:RowDataPacket[]=[],customerId='';
  try {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await c.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    const [customers]=await c.execute<RowDataPacket[]>(
      "SELECT c.id FROM customers c WHERE LEFT(c.name,13)='P03-PKG-TEST-' AND EXISTS (SELECT 1 FROM invoices i WHERE i.customer_id=c.id AND i.status='ISSUED') ORDER BY c.id DESC LIMIT 1");
    if(!customers.length) throw new Error('No retained Package 03 synthetic TEST customer. Do not create new documents for this verifier.');
    customerId=String(customers[0].id);
    [invoices]=await c.execute<RowDataPacket[]>('SELECT id,status,currency,grand_total,due_date,invoice_date,billing_plan_id,source_invoice_id FROM invoices WHERE customer_id=? ORDER BY invoice_date DESC,id DESC',[customerId]);
    [payments]=await c.execute<RowDataPacket[]>("SELECT p.invoice_id,p.received_amount,p.tds_amount FROM invoice_payments p JOIN invoices i ON i.id=p.invoice_id WHERE i.customer_id=? AND p.status='ACTIVE'",[customerId]);
    [notes]=await c.execute<RowDataPacket[]>("SELECT a.invoice_id,a.type,a.total FROM adjustment_notes a JOIN invoices i ON i.id=a.invoice_id WHERE i.customer_id=? AND a.status='ISSUED'",[customerId]);
    await c.commit();
  } catch(e) { try {await c.rollback();} catch {/* discard */} throw e; }
  finally { c.destroy(); }
  assert.ok(invoices.length>0 && invoices.length<=100,'Expected retained fixture with at most 100 invoices.');
  step='history and independent reconciliation';
  const query='?customerId='+encodeURIComponent(customerId)+'&limit=100';
  const h=await get('/reports/customer-history'+query);
  assert.equal(h.pagination.totalRecords,invoices.length);
  assert.deepEqual(h.items.map((x:{id:string})=>x.id),invoices.map(x=>String(x.id)));
  type Totals={issued:bigint;credit:bigint;debit:bigint;received:bigint;tds:bigint;outstanding:bigint;overdue:bigint;dueDraftCount:number;issuedCount:number;unpaidCount:number;overdueCount:number;paidCount:number};
  const groups=new Map<string,Totals>();
  for(const [index,i] of invoices.entries()){
    const key=String(i.currency);
    let s=groups.get(key);
    if(!s){s={issued:0n,credit:0n,debit:0n,received:0n,tds:0n,outstanding:0n,overdue:0n,dueDraftCount:0,issuedCount:0,unpaidCount:0,overdueCount:0,paidCount:0};groups.set(key,s);}
    const row=h.items[index];
    assert.equal(row.billingPlanId,i.billing_plan_id==null?null:String(i.billing_plan_id));
    assert.equal(row.sourceInvoiceId,i.source_invoice_id==null?null:String(i.source_invoice_id));
    if(i.status==='DRAFT'&&String(i.invoice_date)<=h.asOf)s.dueDraftCount++;
    if(i.status!=='ISSUED'){assert.equal(row.balance,null);assert.equal(row.paymentStatus,'NOT_APPLICABLE');continue;}
    const received=payments.filter(p=>String(p.invoice_id)===String(i.id)).reduce((n,p)=>n+units(p.received_amount),0n);
    const tds=payments.filter(p=>String(p.invoice_id)===String(i.id)).reduce((n,p)=>n+units(p.tds_amount),0n);
    const credit=notes.filter(p=>String(p.invoice_id)===String(i.id)&&p.type==='CREDIT').reduce((n,p)=>n+units(p.total),0n);
    const debit=notes.filter(p=>String(p.invoice_id)===String(i.id)&&p.type==='DEBIT').reduce((n,p)=>n+units(p.total),0n);
    const amount=units(i.grand_total),balance=amount+debit-credit-received-tds;
    assert.ok(balance>=0n);assert.equal(row.balance,decimal(balance));
    assert.equal(row.receivedTotal,decimal(received));assert.equal(row.tdsTotal,decimal(tds));
    assert.equal(row.creditTotal,decimal(credit));assert.equal(row.debitTotal,decimal(debit));
    assert.equal(row.paymentStatus,balance===0n?'PAID':received+tds>0n?'PARTIAL':'UNPAID');
    const late=balance>0n&&String(i.due_date)<h.asOf;assert.equal(row.overdue,late);
    s.issued+=amount;s.received+=received;s.tds+=tds;s.credit+=credit;s.debit+=debit;s.outstanding+=balance;s.issuedCount++;
    if(balance>0n)s.unpaidCount++;else s.paidCount++;
    if(late){s.overdue+=balance;s.overdueCount++;}
  }
  assert.equal(h.currencySummary.length,groups.size);
  for(const r of h.currencySummary){
    const s=groups.get(r.currency);assert.ok(s);
    for(const [field,n] of Object.entries({issuedTotal:s.issued,creditTotal:s.credit,debitTotal:s.debit,receivedTotal:s.received,tdsTotal:s.tds,outstandingTotal:s.outstanding,overdueTotal:s.overdue}))
      assert.equal(r[field],decimal(n));
    for(const field of ['issuedCount','unpaidCount','overdueCount','paidCount','dueDraftCount'] as const)assert.equal(r[field],s[field]);
  }
  console.log('PASS - existing TEST invoice chain, per-currency totals, cash, TDS, active receipt and issued adjustment reconciliation');
  step='dashboard and export';
  const d=await get('/reports/dashboard'+query);assert.equal(d.asOf,h.asOf);
  assert.deepEqual(d.currencySummary,h.currencySummary);
  const ids=(section:{items:{id:string}[]})=>section.items.map(x=>x.id);
  assert.deepEqual(ids(d.issuedInvoices),h.items.filter((x:{status:string})=>x.status==='ISSUED').map((x:{id:string})=>x.id));
  assert.deepEqual(ids(d.overdueInvoices),h.items.filter((x:{overdue:boolean})=>x.overdue).map((x:{id:string})=>x.id));
  assert.deepEqual(ids(d.unpaidInvoices),h.items.filter((x:{balance:string|null})=>x.balance!==null&&x.balance!=='0.00').map((x:{id:string})=>x.id));
  const csv=await agent.get(base+'/reports/customer-history/export?customerId='+encodeURIComponent(customerId));
  assert.equal(csv.status,200);assert.match(String(csv.headers['content-type']),/text\/csv/);
  assert.equal(csv.headers['cache-control'],'private, no-store');
  for(const i of invoices)assert.ok(csv.text.includes('"'+String(i.id)+'",'));
  exact(await agent.get(base+'/reports/customer-history?dateFrom=2026-12-31&dateTo=2026-01-01'),422);
  console.log('PASS - dashboard reconciliation, filters and CSV');
  console.log('PACKAGE04 TEST VERIFICATION PASSED. Existing fixtures only. No document numbers consumed; no email sent.');
} catch(e) {
  console.error('FAIL - '+step+': '+(e instanceof Error&&/^(Expected HTTP|No retained)/.test(e.message)?e.message:'Assertion or operation failed.'));
  process.exitCode=1;
} finally {
  password='';
  if(loggedIn)try{await post('/auth/logout',{});}catch{console.error('TEST logout failed');process.exitCode=1;}
  await pool.end();
}
