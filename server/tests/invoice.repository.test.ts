import {beforeEach,describe,it,expect,vi} from 'vitest';
const mock=vi.hoisted(()=>({execute:vi.fn()}));
vi.mock('../src/database/transaction.js',()=>({withTransaction:(f:(c:unknown)=>unknown)=>f({execute:mock.execute})}));
import {issueInvoice,saveDraft,duplicateInvoice,cancelInvoice,formatInvoiceNumber,stateCode,preview} from '../src/modules/invoices/invoices.repository.js';
const actor={userId:'1',requestId:'test-request'};
const draft={customerId:'1',documentType:'ONE_TIME' as const,invoiceDate:'2026-12-23',dueDate:'2027-01-23',poReference:null,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:null,taxTreatment:'NON_GST' as const,bankAccountId:'1',notes:null,terms:null,lines:[{serviceId:null,description:'Service',sacCode:null,unit:'Hour',quantity:'2',unitRate:'100',discountAmount:'0',taxRateId:null}]};
const company={legalName:'Test Company',billingAddress:'Pune',state:'Maharashtra',pin:'411001',country:'IN',gstRegistrationStatus:'UNREGISTERED',gstin:null,pan:null,cin:null,email:'test@example.invalid',phone:null,logoAssetId:null,signatureAssetId:null};
const tax={irnApplicability:'NOT_APPLICABLE',lutReference:null,lutValidFrom:null,lutValidTo:null,exportTaxTreatment:'NOT_APPLICABLE'};
const billing={financialYear:'2026-27',invoicePrefix:'I',startingNumber:1,padding:3,creditNotePrefix:'C',debitNotePrefix:'D',dueDays:30,currency:'INR',terms:'',notes:'',invoiceFooter:''};
const bank={bankName:'Test Bank',accountHolder:'Test Company',accountNumber:'0123456789',ifsc:'ABCD0123456',swift:null,branch:'Pune',upiId:null};
const customer={id:'1',name:'Test',currency:'INR',country_code:'IN',state_code:'Maharashtra'};
function header(status='DRAFT',version=1){return {id:'1',customer_id:'1',bank_account_id:'1',document_type:'ONE_TIME',invoice_date:'2026-12-23',due_date:'2027-01-23',po_reference:null,period_start:null,period_end:null,currency:'INR',fx_rate:null,fx_rate_date:null,place_of_supply:null,tax_treatment:'NON_GST',notes:null,terms:null,totals:{grandTotal:'200.00'},financial_year:'2026-27',status,version,invoice_no:status==='DRAFT'?null:'I/2026-27/001',issued_snapshot:status==='DRAFT'?null:{company,customer,bank,billing,tax}};}
let current:ReturnType<typeof header>,settingsTax:typeof tax;
const lines=[{id:'1',line_no:1,service_id:null,tax_rate_id:null,description:'Service',sac_code:null,unit:'Hour',quantity:'2.000000',unit_rate:'100.000000',discount_amount:'0.000000',amounts:{lineTotal:'200.00'}}];
beforeEach(()=>{
 current=header();settingsTax={...tax};
 mock.execute.mockImplementation(async(sql:string,args:unknown[]=[])=>{
  if(sql.startsWith('SELECT * FROM invoices'))return [[current],[]];
  if(sql.startsWith('SELECT * FROM invoice_lines'))return [lines,[]];
  if(sql.includes('FROM invoice_payments')||sql.includes('FROM adjustment_notes'))return [[],[]];
  if(sql.includes('FROM invoice_irn'))return [[],[]];
  if(sql.includes('FROM invoice_documents'))return [[],[]];
  if(sql.includes('LAST_INSERT_ID'))return [[{id:'1'}],[]];
  if(sql.includes('FROM customers'))return [[customer],[]];
  if(sql.includes('FROM company_settings'))return [[{payload:company}],[]];
  if(sql.includes('FROM tax_settings'))return [[{payload:settingsTax}],[]];
  if(sql.includes('FROM billing_settings'))return [[{payload:billing}],[]];
  if(sql.includes('FROM bank_accounts'))return [[{payload:bank,is_default:1}],[]];
  if(sql.startsWith('SELECT CAST(next_number'))return [[{next_number:'1',prefix:'I',last_issued_number:null}],[]];
  if(sql.startsWith('UPDATE invoices SET status=?,invoice_no=')){current={...header(String(args[0]),2),invoice_no:String(args[1]),issued_snapshot:JSON.parse(String(args[2]))};}
  if(sql.startsWith('SELECT id FROM invoice_emails'))return [[],[]];
  if(sql.startsWith("UPDATE invoices SET status='CANCELLED'"))current={...current,status:'CANCELLED',version:current.version+1};
  return [{affectedRows:1},[]];
 });
});
const writes=(fragment:string)=>mock.execute.mock.calls.filter(([sql])=>String(sql).includes(fragment));
describe('Invoice transaction orchestration (mock SQL)',()=>{
 it('does not allocate numbers on preview',async()=>{expect((await preview(draft)).totals.grandTotal).toBe('200.00');expect(writes('document_sequences')).toHaveLength(0);expect(writes('INSERT')).toHaveLength(0);});
 it('issues exactly once and replays issued response without sequence mutation',async()=>{const first=await issueInvoice('1','"1"',actor);expect(first.invoiceNo).toBe('I/2026-27/001');expect(first.status).toBe('ISSUED');expect(writes('UPDATE document_sequences')).toHaveLength(1);const again=await issueInvoice('1','"1"',actor);expect(again.invoiceNo).toBe(first.invoiceNo);expect(writes('UPDATE document_sequences')).toHaveLength(1);});
 it('blocks stale issue before allocation',async()=>{await expect(issueInvoice('1','"0"',actor)).rejects.toMatchObject({statusCode:412});expect(writes('document_sequences')).toHaveLength(0);});
 it('blocks unconfirmed IRN applicability',async()=>{settingsTax.irnApplicability='PENDING_CONFIRMATION';await expect(issueInvoice('1','"1"',actor)).rejects.toMatchObject({code:'TAX_CONFIGURATION_REQUIRED'});expect(writes('document_sequences')).toHaveLength(0);});
 it('sets pending IRN status when required',async()=>{settingsTax.irnApplicability='APPLICABLE';expect((await issueInvoice('1','"1"',actor)).status).toBe('PENDING_IRN');});
 it('rejects editing an issued invoice',async()=>{current=header('ISSUED',2);await expect(saveDraft(draft,'1','"2"',actor)).rejects.toMatchObject({statusCode:409});expect(writes('UPDATE invoices')).toHaveLength(0);});
 it('cancels without reallocating or reusing document numbers',async()=>{current=header('ISSUED',2);expect((await cancelInvoice('1',{reason:'Test cancellation',cancellationReference:null},'"2"',actor)).status).toBe('CANCELLED');expect(writes('document_sequences')).toHaveLength(0);});
 it('validates supported invoice series length and canonical states',()=>{expect(()=>formatInvoiceNumber('LONGPREFIX','2026-27',1n,9)).toThrow();expect(stateCode('Maharashtra')).toBe('27');expect(stateCode('27')).toBe('27');expect(stateCode('MH')).toBeNull();});
});

describe('Recurring integration preserves invoice integrity',()=>{
 it('locks linked draft customer, currency and period',async()=>{
  current={...header(),billing_plan_id:'5',document_type:'BILLING_PERIOD',period_start:'2026-12-01',period_end:'2026-12-31'} as any;
  await expect(saveDraft(draft,'1','"1"',actor)).rejects.toMatchObject({statusCode:409});
  expect(writes('UPDATE invoices')).toHaveLength(0);
 });
 it('duplicates one-time invoice via draft path with source link and no number',async()=>{
  await duplicateInvoice('1',{invoiceDate:'2026-12-24',dueDate:'2027-01-24',fxRate:null,fxRateDate:null},actor);
  const sql=writes('INSERT INTO invoices')[0];
  expect(sql[0]).toContain('billing_plan_id,source_invoice_id');expect(sql[1].slice(-2)).toEqual([null,'1']);
  expect(writes('document_sequences')).toHaveLength(0);
 });
 it('rejects duplication of recurring invoice',async()=>{
  current={...header(),document_type:'BILLING_PERIOD'};await expect(duplicateInvoice('1',{invoiceDate:'2026-12-24',dueDate:'2027-01-24',fxRate:null,fxRateDate:null},actor)).rejects.toMatchObject({statusCode:409});
 });
});
