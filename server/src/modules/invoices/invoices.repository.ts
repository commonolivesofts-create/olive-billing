import {ledger,ledgerJoins,ledgerColumns,statusSQL} from '../settlements/ledger.js';
import {settlement} from '../settlements/money.js';
import type {PoolConnection,RowDataPacket} from 'mysql2/promise';
import {withTransaction} from '../../database/transaction.js';
import {AppError} from '../../utils/app-error.js';
import {companySchema,billingSchema,taxSchema,bankSchema} from '../settings/settings.schemas.js';
import {calculate,type TaxMode} from './calculation.js';
import {draftSchema,financialYear,type Draft,listSchema,cancelSchema,irnSchema} from './invoice.schemas.js';
import type {z} from 'zod';
import QRCode from 'qrcode';
import {verifyConfiguredQr} from './invoice.irn.js';
import {createHash} from 'node:crypto';
import {makeInvoicePdf,decodeImage} from './invoice.pdf.js';

export type Actor={userId:string|null;requestId:string};
type Row=RowDataPacket;
export const conflict=(message:string):never=>{throw new AppError(409,'INVALID_STATUS',message);};
const configError=(message:string):never=>{throw new AppError(409,'TAX_CONFIGURATION_REQUIRED',message);};
const invalid=(message:string):never=>{throw new AppError(422,'VALIDATION_ERROR',message);};
const json=<T>(v:unknown):T=>typeof v==='string'?JSON.parse(v) as T:v as T;
const nullableId=(v:unknown)=>v==null?null:String(v);
const str=(v:unknown)=>String(v);
const date=(v:unknown)=>String(v).slice(0,10);
const timestamp=(v:unknown)=>v==null?null:new Date(String(v).replace(' ','T')+(String(v).endsWith('Z')?'':'Z')).toISOString();
async function rows(c:PoolConnection,sql:string,args:(string|number|null|Buffer)[]=[]){const [r]=await c.execute<Row[]>(sql,args);return r;}
async function audit(c:PoolConnection,actor:Actor,action:string,id:string){await c.execute('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,request_id,details) VALUES(?,?,?,?,?,NULL)',[actor.userId,action,'INVOICE',id,actor.requestId]);}
async function newId(c:PoolConnection){return str((await rows(c,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id);}
async function singleton(c:PoolConnection,table:'company_settings'|'billing_settings'|'tax_settings'){
 const r=(await rows(c,`SELECT payload FROM ${table} WHERE id=1 FOR UPDATE`))[0];return r?json<unknown>(r.payload):null;
}
function assertVersion(r:Row,etag:string|undefined){if(etag!==`"${r.version}"`)throw new AppError(412,'VERSION_CONFLICT','Refresh invoice before changing it.');}
async function header(c:PoolConnection,id:string,lock=false){
 const r=(await rows(c,'SELECT * FROM invoices WHERE id=?'+(lock?' FOR UPDATE':''),[id]))[0];
 if(!r)throw new AppError(404,'NOT_FOUND','Invoice not found.');return r;
}
async function detail(c:PoolConnection,r:Row){
 const lines=await rows(c,'SELECT * FROM invoice_lines WHERE invoice_id=? ORDER BY line_no',[str(r.id)]);
 const snapshot=r.issued_snapshot?json<Record<string,unknown>>(r.issued_snapshot):null;
 const customer=snapshot?.customer as Record<string,unknown>|undefined ?? (await rows(c,'SELECT name FROM customers WHERE id=?',[str(r.customer_id)]))[0];
 const irn=(await rows(c,'SELECT irn,ack_no,ack_at,verified_at,cancellation_reference FROM invoice_irn WHERE invoice_id=?',[str(r.id)]))[0]??null;
 return {id:str(r.id),billingPlanId:nullableId(r.billing_plan_id),sourceInvoiceId:nullableId(r.source_invoice_id),version:Number(r.version),status:str(r.status),invoiceNo:r.invoice_no,financialYear:r.financial_year,customerId:str(r.customer_id),customerName:customer?.name,documentType:r.document_type,invoiceDate:date(r.invoice_date),dueDate:date(r.due_date),poReference:r.po_reference,periodStart:r.period_start?date(r.period_start):null,periodEnd:r.period_end?date(r.period_end):null,currency:r.currency,fxRate:r.fx_rate,fxRateDate:r.fx_rate_date?date(r.fx_rate_date):null,placeOfSupply:r.place_of_supply,taxTreatment:r.tax_treatment,bankAccountId:nullableId(r.bank_account_id),notes:r.notes,terms:r.terms,lines:lines.map(l=>({id:str(l.id),lineNo:l.line_no,serviceId:nullableId(l.service_id),taxRateId:nullableId(l.tax_rate_id),description:l.description,sacCode:l.sac_code,unit:l.unit,quantity:l.quantity,unitRate:l.unit_rate,...json<Record<string,unknown>>(l.amounts),discountAmount:l.discount_amount})),totals:json<Record<string,unknown>>(r.totals),snapshot,irn,issuedAt:timestamp(r.issued_at),cancelledAt:timestamp(r.cancelled_at),cancellationReason:r.cancellation_reason,cancellationReference:r.cancellation_reference,...await ledger(c,r),createdAt:timestamp(r.created_at),updatedAt:timestamp(r.updated_at)};
}
async function draftFrom(c:PoolConnection,r:Row):Promise<Draft>{
 const d=await detail(c,r);
 return draftSchema.parse({customerId:d.customerId,documentType:d.documentType,invoiceDate:d.invoiceDate,dueDate:d.dueDate,poReference:d.poReference,periodStart:d.periodStart,periodEnd:d.periodEnd,currency:d.currency,fxRate:d.fxRate,fxRateDate:d.fxRateDate,placeOfSupply:d.placeOfSupply,taxTreatment:d.taxTreatment,bankAccountId:d.bankAccountId,notes:d.notes,terms:d.terms,
 lines:(await rows(c,'SELECT * FROM invoice_lines WHERE invoice_id=? ORDER BY line_no',[d.id])).map(l=>({serviceId:nullableId(l.service_id),taxRateId:nullableId(l.tax_rate_id),description:l.description,sacCode:l.sac_code,unit:l.unit,quantity:l.quantity,unitRate:l.unit_rate,discountAmount:l.discount_amount}))});
}
const normalized=(s:string)=>s.trim().toLowerCase();
const states:Record<string,string>={'01':'jammu and kashmir','02':'himachal pradesh','03':'punjab','04':'chandigarh','05':'uttarakhand','06':'haryana','07':'delhi','08':'rajasthan','09':'uttar pradesh','10':'bihar','11':'sikkim','12':'arunachal pradesh','13':'nagaland','14':'manipur','15':'mizoram','16':'tripura','17':'meghalaya','18':'assam','19':'west bengal','20':'jharkhand','21':'odisha','22':'chhattisgarh','23':'madhya pradesh','24':'gujarat','26':'dadra and nagar haveli and daman and diu','27':'maharashtra','29':'karnataka','30':'goa','31':'lakshadweep','32':'kerala','33':'tamil nadu','34':'puducherry','35':'andaman and nicobar islands','36':'telangana','37':'andhra pradesh','38':'ladakh'};
export function stateCode(value:string){const v=normalized(value);return Object.keys(states).find(key=>key===v||states[key]===v)??null;}

async function prepare(c:PoolConnection,d:Draft,issue=false){
 const customer=(await rows(c,'SELECT * FROM customers WHERE id=? AND is_active=1 FOR UPDATE',[d.customerId]))[0];
 if(!customer)invalid('Customer is missing or inactive.');
 if(customer.currency!==d.currency)invalid('Invoice currency must match customer currency.');
 const companyResult=companySchema.safeParse(await singleton(c,'company_settings'));
 const taxResult=taxSchema.safeParse(await singleton(c,'tax_settings'));
 const company=companyResult.success?companyResult.data:null,tax=taxResult.success?taxResult.data:null;
 let mode:TaxMode='NONE';
 if(d.taxTreatment!=='NON_GST'){
  if(!company||company.gstRegistrationStatus!=='REGISTERED'||!tax)configError('Valid registered company and tax settings required.');
  if(d.taxTreatment==='DOMESTIC'){
   if(customer.country_code!=='IN'||customer.gst_type==='SEZ'||customer.gst_type==='EXPORT'||!d.placeOfSupply)invalid('Domestic GST requires Indian customer and place of supply.');
   // Match the configured state vocabulary, not inferred customer geography.
   const supply=stateCode(d.placeOfSupply!),customerState=stateCode(str(customer.state_code)),supplierState=stateCode(company!.state);
   if(!supply||!customerState||!supplierState||supply!==customerState||company!.gstin?.slice(0,2)!==supplierState||(customer.gstin&&str(customer.gstin).slice(0,2)!==customerState))configError('Use matching canonical Indian state names/codes and GST registration information.');

   if(company!.country!=='IN')configError('Indian supplier configuration required.');
   mode=supplierState===supply?'SPLIT':'IGST';
  }else{
   if(customer.gst_type!=='EXPORT'||customer.country_code==='IN'||tax!.exportTaxTreatment!==d.taxTreatment)configError('Approved export setting and export customer required.');
   if(d.taxTreatment==='LUT_WITHOUT_IGST'&&(!tax!.lutReference||!tax!.lutValidFrom||!tax!.lutValidTo||d.invoiceDate<tax!.lutValidFrom||d.invoiceDate>tax!.lutValidTo))configError('Valid LUT required on invoice date.');
   mode=d.taxTreatment==='IGST_PAID'?'IGST':'NONE';
  }
 }
 let bank:null|Record<string,unknown>=null;
 if(d.bankAccountId){
  const b=(await rows(c,'SELECT payload,is_default FROM bank_accounts WHERE id=? FOR UPDATE',[d.bankAccountId]))[0];if(!b)invalid('Bank account not found.');
  bank=bankSchema.parse({...json<Record<string,unknown>>(b.payload),isDefault:!!b.is_default});
 }
 const calculatedLines=[];
 for(const l of d.lines){
  if(l.serviceId){
   const svc=(await rows(c,'SELECT id,currency FROM services WHERE id=? AND is_active=1 FOR UPDATE',[l.serviceId]))[0];
   if(!svc||svc.currency!==d.currency)invalid('Service inactive, missing or currency mismatch.');
  }
  let gstRate='0';
  if(l.taxRateId){
   const rate=(await rows(c,'SELECT treatment,rate_percent FROM tax_rates WHERE id=? AND is_active=1 AND effective_from<=? AND (effective_to IS NULL OR effective_to>=?) FOR UPDATE',[l.taxRateId,d.invoiceDate,d.invoiceDate]))[0];
   if(!rate)invalid('Tax rate missing, inactive or not effective on invoice date.');
   if(d.taxTreatment==='NON_GST'&&rate.treatment!=='NON_GST')invalid('Non-GST invoice requires non-GST tax rates.');
   if(d.taxTreatment!=='NON_GST'&&rate.treatment==='NON_GST')invalid('Non-GST rate cannot be used in GST invoice.');
   gstRate=str(rate.rate_percent);
  }else if(d.taxTreatment!=='NON_GST')invalid('Tax rate required for GST line.');
  calculatedLines.push({...l,gstRate});
 }
 let calculated;
 try{calculated=calculate(calculatedLines,mode,d.fxRate);}catch(e){if(e instanceof RangeError)invalid(e.message);throw e;}
 if(issue){
  if(!company||!tax)configError('Company and tax settings are required before issue.');
  if(tax!.irnApplicability==='PENDING_CONFIRMATION')configError('IRN applicability must be confirmed before issue.');
  if(!d.lines.length||calculated.grandTotal==='0.00')invalid('Issue requires at least one line and a positive total.');
  if(!bank)invalid('Select a bank account before issue.');
  if(d.taxTreatment==='NON_GST'&&company!.gstRegistrationStatus==='REGISTERED'&&d.lines.some(l=>!l.taxRateId))configError('Registered-company non-GST issuance requires an explicitly selected non-GST tax master on each line.');
 }
 const {lines:amounts,...totals}=calculated;
 return {lines:calculatedLines.map((l,i)=>({...l,amounts:amounts[i]})),totals,company,tax,customer,bank};
}
type Prepared=Awaited<ReturnType<typeof prepare>>;
const totalColumns='subtotal,discount_total,taxable_total,cgst_total,sgst_utgst_total,igst_total,round_off,grand_total,total_inr';
const totalValues=(p:Prepared)=>[p.totals.subtotal,p.totals.discountTotal,p.totals.taxableTotal,p.totals.cgstTotal,p.totals.sgstUtgstTotal,p.totals.igstTotal,p.totals.roundOff,p.totals.grandTotal,p.totals.totalInr];
async function saveLines(c:PoolConnection,id:string,p:Prepared){
 await c.execute('DELETE FROM invoice_lines WHERE invoice_id=?',[id]);
 for(const [i,l] of p.lines.entries())await c.execute('INSERT INTO invoice_lines(invoice_id,line_no,service_id,tax_rate_id,description,sac_code,unit,quantity,unit_rate,discount_amount,gst_rate,amounts,taxable_amount,cgst_amount,sgst_utgst_amount,igst_amount,line_total) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[id,i+1,l.serviceId,l.taxRateId,l.description,l.sacCode,l.unit,l.quantity,l.unitRate,l.discountAmount,l.gstRate,JSON.stringify(l.amounts),l.amounts.taxableAmount,l.amounts.cgstAmount,l.amounts.sgstUtgstAmount,l.amounts.igstAmount,l.amounts.lineTotal]);
}
export const preview=(d:Draft)=>withTransaction(async c=>{const p=await prepare(c,d);return {lines:p.lines.map(l=>({...l,...l.amounts,discountAmount:l.discountAmount})),totals:p.totals,financialYear:financialYear(d.invoiceDate)};});
export const getInvoice=(id:string)=>withTransaction(async c=>detail(c,await header(c,id,true)));
/** Reuse the existing invoice preparation in the caller-owned transaction. */
export async function saveDraftInTransaction(c:PoolConnection,d:Draft,id:string|null,etag:string|undefined,actor:Actor,link?:{billingPlanId:string|null;sourceInvoiceId:string|null}){
 if(id){
  const old=await header(c,id,true);
  if(old.status!=='DRAFT')conflict('Only drafts may be edited.');
  assertVersion(old,etag);
  if(old.billing_plan_id!=null&&(d.customerId!==str(old.customer_id)||d.documentType!==old.document_type||d.currency!==old.currency||d.periodStart!==date(old.period_start)||d.periodEnd!==date(old.period_end)))conflict('Recurring draft customer, currency and billing period are locked.');
 }
 const p=await prepare(c,d);
 const values=[d.customerId,d.bankAccountId,d.documentType,financialYear(d.invoiceDate),d.invoiceDate,d.dueDate,d.poReference,d.periodStart,d.periodEnd,d.currency,d.fxRate,d.fxRateDate,d.placeOfSupply,d.taxTreatment,d.notes,d.terms,JSON.stringify(p.totals),...totalValues(p)];
 const keys='customer_id,bank_account_id,document_type,financial_year,invoice_date,due_date,po_reference,period_start,period_end,currency,fx_rate,fx_rate_date,place_of_supply,tax_treatment,notes,terms,totals,'+totalColumns;
 const creating=!id;
 if(id)await c.execute('UPDATE invoices SET '+keys.split(',').map(k=>k+'=?').join(',')+',version=version+1 WHERE id=?',[...values,id]);
 else{
  if(link)await c.execute(`INSERT INTO invoices(${keys},billing_plan_id,source_invoice_id) VALUES(${values.map(()=>'?').join(',')},?,?)`,[...values,link.billingPlanId,link.sourceInvoiceId]);
  else await c.execute(`INSERT INTO invoices(${keys}) VALUES(${values.map(()=>'?').join(',')})`,values);
  id=await newId(c);
 }
 await saveLines(c,id,p);await audit(c,actor,creating?'INVOICE_DRAFT_CREATE':'INVOICE_DRAFT_UPDATE',id);
 return detail(c,await header(c,id));
}
export const saveDraft=(d:Draft,id:string|null,etag:string|undefined,actor:Actor)=>withTransaction(c=>saveDraftInTransaction(c,d,id,etag,actor));

export const duplicateInvoice=(id:string,input:{invoiceDate:string;dueDate:string;fxRate:string|null;fxRateDate:string|null},actor:Actor)=>withTransaction(async c=>{
 const original=await header(c,id,true);
 if(original.document_type!=='ONE_TIME'||original.billing_plan_id!=null)conflict('Only one-time invoices may be duplicated.');
 const candidate=draftSchema.safeParse({...await draftFrom(c,original),...input,periodStart:null,periodEnd:null});
 if(!candidate.success)invalid('New invoice dates or exchange rate are invalid.');
 return saveDraftInTransaction(c,candidate.data!,null,undefined,actor,{billingPlanId:null,sourceInvoiceId:id});
});
export const listInvoices=(q:z.infer<typeof listSchema>)=>withTransaction(async c=>{
 const where=['1=1'],args:(string|number)[]=[];
 if(q.search){where.push('(LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(i.issued_snapshot,\'$.customer.name\')),c.name))>0 OR LOCATE(?,i.invoice_no)>0 OR LOCATE(?,i.po_reference)>0)');args.push(q.search,q.search,q.search);}
 for(const [k,v,op] of [['i.customer_id',q.customerId,'='],['i.invoice_date',q.dateFrom,'>='],['i.invoice_date',q.dateTo,'<='],['i.financial_year',q.financialYear,'='],['i.status',q.status,'=']] as const){if(v){where.push(k+op+'?');args.push(v);}}
 if(q.paymentStatus){where.push('('+statusSQL+')=?');args.push(q.paymentStatus);}
 if(q.dateFrom&&q.dateTo&&q.dateFrom>q.dateTo)invalid('Invalid date range.');
 const from=' FROM invoices i JOIN customers c ON c.id=i.customer_id '+ledgerJoins+' WHERE '+where.join(' AND ');
 const n=Number((await rows(c,'SELECT COUNT(*) AS n'+from,args))[0].n);
 const found=await rows(c,"SELECT i.id,i.billing_plan_id,i.source_invoice_id,i.version,i.invoice_no,i.invoice_date,i.due_date,i.financial_year,i.status,i.currency,i.customer_id,i.totals,i.grand_total,"+ledgerColumns+",COALESCE(JSON_UNQUOTE(JSON_EXTRACT(i.issued_snapshot,'$.customer.name')),c.name) AS customer_name"+from+' ORDER BY i.invoice_date DESC,i.id DESC LIMIT ? OFFSET ?',[...args,q.limit,(q.page-1)*q.limit]);
 const totalPages=Math.ceil(n/q.limit);
 return {data:found.map(r=>({id:str(r.id),billingPlanId:nullableId(r.billing_plan_id),sourceInvoiceId:nullableId(r.source_invoice_id),version:r.version,invoiceNo:r.invoice_no,invoiceDate:date(r.invoice_date),dueDate:date(r.due_date),financialYear:r.financial_year,status:r.status,currency:r.currency,customerId:str(r.customer_id),customerName:r.customer_name,totals:json(r.totals),...settlement(str(r.grand_total),str(r.credit),str(r.debit),str(r.received),str(r.tds),r.status,date(r.due_date))})),meta:{pagination:{page:q.page,limit:q.limit,totalRecords:n,totalPages,hasNextPage:q.page<totalPages,hasPreviousPage:q.page>1}}};
});
export function formatInvoiceNumber(prefix:string,fy:string,n:bigint,padding:number){
 const number=prefix+'/'+fy+'/'+n.toString().padStart(padding,'0');
 if(n<1n||number.length>16)conflict('Invoice number exceeds configured series capacity.');return number;
}
export const issueInvoice=(id:string,etag:string|undefined,actor:Actor)=>withTransaction(async c=>{
 const r=await header(c,id,true);
 // Repeated issue returns the original document and never allocates another number.
 if(r.status==='ISSUED'||r.status==='PENDING_IRN')return detail(c,r);
 if(r.status!=='DRAFT')conflict('Invoice cannot be issued.');assertVersion(r,etag);
 const d=await draftFrom(c,r);
 const billing=billingSchema.safeParse(await singleton(c,'billing_settings'));
 if(!billing.success||billing.data.financialYear!==financialYear(d.invoiceDate))configError('Approved billing settings for the invoice financial year required.');
 const b=billing.data!;
 const p=await prepare(c,d,true);
 await c.execute("INSERT INTO document_sequences(document_type,financial_year,prefix,next_number,last_issued_number) VALUES('INVOICE',?,?,?,NULL) ON DUPLICATE KEY UPDATE id=id",[b.financialYear,b.invoicePrefix,b.startingNumber]);
 const seq=(await rows(c,"SELECT CAST(next_number AS CHAR) AS next_number,prefix,last_issued_number FROM document_sequences WHERE document_type='INVOICE' AND financial_year=? FOR UPDATE",[b.financialYear]))[0];
 const n=BigInt(seq.next_number);
 if(seq.last_issued_number!==null){
  const previous=(await rows(c,"SELECT issued_snapshot FROM invoices WHERE financial_year=? AND invoice_no IS NOT NULL ORDER BY id LIMIT 1 FOR UPDATE",[b.financialYear]))[0];
  if(!previous)conflict('Existing sequence history requires owner reconciliation.');
  const locked=json<{billing:{startingNumber:number;padding:number;invoicePrefix:string}}>(previous.issued_snapshot).billing;
  if(locked.startingNumber!==b.startingNumber||locked.padding!==b.padding||locked.invoicePrefix!==b.invoicePrefix)conflict('Issued series prefix, starting number and padding are immutable.');
 }
 if(seq.prefix!==b.invoicePrefix||(seq.last_issued_number!==null&&n<=BigInt(seq.last_issued_number)))conflict('Numbering continuity conflict.');
 const number=formatInvoiceNumber(b.invoicePrefix,b.financialYear,n,b.padding);
 if((await rows(c,'SELECT id FROM adjustment_notes WHERE financial_year=? AND note_no=?',[b.financialYear,number])).length)conflict('Document number already exists.');
 const snapshot={customer:p.customer,company:p.company,bank:p.bank,tax:p.tax,billing:b};
 // Verify branding assets can be rendered before committing issuance; immutable asset IDs.
 for(const assetId of [p.company?.logoAssetId,p.company?.signatureAssetId])if(assetId){
  const asset=(await rows(c,'SELECT bytes FROM company_assets WHERE id=?',[assetId]))[0];
  if(!asset)invalid('Company branding asset missing.');decodeImage(asset.bytes);
 }
 await saveLines(c,id,p);
 const status=p.tax!.irnApplicability==='APPLICABLE'?'PENDING_IRN':'ISSUED';
 await c.execute('UPDATE invoices SET status=?,invoice_no=?,issued_snapshot=?,totals=?,'+totalColumns.split(',').map(k=>k+'=?').join(',')+',issued_at=CURRENT_TIMESTAMP(3),version=version+1 WHERE id=?',[status,number,JSON.stringify(snapshot),JSON.stringify(p.totals),...totalValues(p),id]);
 await c.execute("UPDATE document_sequences SET next_number=?,last_issued_number=? WHERE document_type='INVOICE' AND financial_year=?",[(n+1n).toString(),n.toString(),b.financialYear]);
 if(status==='ISSUED')await ensureDocument(c,id);
 await audit(c,actor,'INVOICE_ISSUE',id);return detail(c,await header(c,id));
});
export const attachIrn=(id:string,v:z.infer<typeof irnSchema>,etag:string|undefined,actor:Actor)=>withTransaction(async c=>{
 const r=await header(c,id,true);assertVersion(r,etag);if(r.status!=='PENDING_IRN')conflict('Invoice is not awaiting IRN.');
 const snap=json<{company:{gstin:string};customer:{gstin:string|null}}>(r.issued_snapshot);
 const totals=json<{totalInr:string}>(r.totals);
 verifyConfiguredQr(v.signedQr,{irn:v.irn,invoiceNo:String(r.invoice_no),date:date(r.invoice_date),seller:snap.company.gstin,buyer:snap.customer.gstin,total:totals.totalInr});
 let qr:Buffer;try{qr=await QRCode.toBuffer(v.signedQr,{errorCorrectionLevel:'M',width:400,margin:4});}catch{throw new AppError(422,'VALIDATION_ERROR','Signed QR payload cannot be encoded.');}
 if(Date.parse(v.ackAt)>Date.now()+60000||v.ackAt.slice(0,10)<date(r.invoice_date))invalid('Invalid acknowledgment date.');
 await c.execute('INSERT INTO invoice_irn(invoice_id,irn,ack_no,ack_at,signed_qr,signed_response,qr_image,verified_by) VALUES(?,?,?,?,?,?,?,?)',[id,v.irn.toLowerCase(),v.ackNo,new Date(v.ackAt).toISOString().slice(0,19).replace('T',' '),v.signedQr,v.signedResponse,qr,actor.userId]);
 await c.execute("UPDATE invoices SET status='ISSUED',version=version+1 WHERE id=?",[id]);await ensureDocument(c,id);await audit(c,actor,'INVOICE_IRN_VERIFY',id);return detail(c,await header(c,id));
});
export const cancelInvoice=(id:string,v:z.infer<typeof cancelSchema>,etag:string|undefined,actor:Actor)=>withTransaction(async c=>{
 const r=await header(c,id,true);assertVersion(r,etag);
 if(r.status!=='ISSUED'&&r.status!=='PENDING_IRN')conflict('Only issued or pending-IRN invoices may be cancelled.');
 if((await rows(c,"SELECT id FROM invoice_payments WHERE invoice_id=? AND status='ACTIVE' FOR UPDATE",[id])).length||(await rows(c,"SELECT id FROM adjustment_notes WHERE invoice_id=? AND status<>'DRAFT' FOR UPDATE",[id])).length)conflict('Reverse active receipts and resolve numbered adjustments before cancellation.');
 const snap=json<{tax:{irnApplicability:string}}>(r.issued_snapshot);
 if(snap.tax.irnApplicability==='APPLICABLE'){
  // Even pending IRN may have been registered externally; require confirmation reference.
  if(!v.cancellationReference)invalid('Approved IRP cancellation/non-registration reference required.');
  await c.execute("UPDATE invoice_irn SET cancellation_reference=?,status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP(3) WHERE invoice_id=?",[v.cancellationReference,id]);
 }
 if((await rows(c,"SELECT id FROM invoice_emails WHERE invoice_id=? AND status IN ('PENDING','UNKNOWN') FOR UPDATE",[id])).length)conflict('Resolve pending/uncertain email delivery before cancellation.');
 await c.execute("UPDATE invoices SET status='CANCELLED',cancellation_reason=?,cancellation_reference=?,cancelled_at=CURRENT_TIMESTAMP(3),version=version+1 WHERE id=?",[v.reason,v.cancellationReference,id]);await audit(c,actor,'INVOICE_CANCEL',id);return detail(c,await header(c,id));
});
export async function ensureDocument(c:PoolConnection,id:string){
 const r=await header(c,id,true);if(r.status!=='ISSUED')conflict('Final PDF requires a released invoice.');
 const old=(await rows(c,'SELECT id,bytes,file_hash FROM invoice_documents WHERE invoice_id=?',[id]))[0];
 if(old){if(createHash('sha256').update(old.bytes).digest('hex')!==old.file_hash)throw new AppError(500,'PDF_GENERATION_FAILED','Stored document integrity check failed.');return {id:str(old.id),bytes:old.bytes as Buffer,hash:str(old.file_hash)};}
 const d=await detail(c,r);const snap=d.snapshot!;const company=snap.company as {logoAssetId:string|null;signatureAssetId:string|null};
 const asset=async(id:string|null)=>id?(await rows(c,'SELECT bytes FROM company_assets WHERE id=?',[id]))[0]?.bytes as Buffer|undefined:undefined;
 const qr=(await rows(c,'SELECT qr_image FROM invoice_irn WHERE invoice_id=?',[id]))[0]?.qr_image as Buffer|undefined;
 const bytes=await makeInvoicePdf(d,await asset(company.logoAssetId),await asset(company.signatureAssetId),qr);
 const hash=createHash('sha256').update(bytes).digest('hex');
 await c.execute('INSERT INTO invoice_documents(invoice_id,bytes,file_hash) VALUES(?,?,?)',[id,bytes,hash]);
 return {id:await newId(c),bytes,hash};
}
export const generateDocument=(id:string)=>withTransaction(c=>ensureDocument(c,id));
export const getDocument=(id:string)=>withTransaction(async c=>{
 const r=await header(c,id);if(r.status!=='ISSUED')conflict('Final document not available.');
 const doc=(await rows(c,'SELECT bytes,file_hash FROM invoice_documents WHERE invoice_id=?',[id]))[0];
 if(!doc)throw new AppError(404,'NOT_FOUND','Generate the final PDF first.');
 if(createHash('sha256').update(doc.bytes).digest('hex')!==doc.file_hash)throw new AppError(500,'PDF_GENERATION_FAILED','Stored document integrity check failed.');
 return doc.bytes as Buffer;
});
