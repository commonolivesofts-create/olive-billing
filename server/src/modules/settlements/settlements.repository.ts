import type {PoolConnection,RowDataPacket} from 'mysql2/promise';
import type {z} from 'zod';
import {withTransaction} from '../../database/transaction.js';
import {AppError} from '../../utils/app-error.js';
import {billingSchema,taxSchema} from '../settings/settings.schemas.js';
import {financialYear,irnSchema} from '../invoices/invoice.schemas.js';
import {formatInvoiceNumber,type Actor} from '../invoices/invoices.repository.js';
import {verifyConfiguredQr} from '../invoices/invoice.irn.js';
import {makeInvoicePdf} from '../invoices/invoice.pdf.js';
import {micros} from '../invoices/calculation.js';
import {createHash} from 'node:crypto';
import QRCode from 'qrcode';
import {receiptSchema,reversalSchema,noteSchema} from './settlement.schemas.js';
import {cents,money,invalid,conflict,today,validateReceipt,adjustmentLine,inr} from './money.js';
import {ledger} from './ledger.js';
type Input=z.infer<typeof noteSchema>;
type Receipt=z.infer<typeof receiptSchema>;
type Row=RowDataPacket;
const str=String;
const json=<T>(v:unknown):T=>typeof v==='string'?JSON.parse(v):v as T;
const date=(v:unknown)=>String(v).slice(0,10);
async function rows(c:PoolConnection,sql:string,args:(string|number|null|Buffer)[]=[]){const [r]=await c.execute<Row[]>(sql,args);return r;}
async function newId(c:PoolConnection){return str((await rows(c,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id);}
async function audit(c:PoolConnection,a:Actor,action:string,entity:string,id:string){await c.execute('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,request_id,details) VALUES(?,?,?,?,?,NULL)',[a.userId,action,entity,id,a.requestId]);}
async function parent(c:PoolConnection,id:string,write=true){
 const r=(await rows(c,'SELECT * FROM invoices WHERE id=? FOR UPDATE',[id]))[0];
 if(!r)throw new AppError(404,'NOT_FOUND','Invoice not found.');
 if(write&&r.status!=='ISSUED')conflict('Only released invoices support settlements.');return r;
}
async function noPending(c:PoolConnection,id:string){if((await rows(c,"SELECT id FROM adjustment_notes WHERE invoice_id=? AND status='PENDING_IRN' FOR UPDATE",[id])).length)conflict('Resolve pending IRN adjustment before posting another settlement.');}
function validDate(v:string,minimum:string){if(v<minimum||v>today())invalid('Date must be from original document date through today (IST).');}
const paymentView=(r:Row)=>({id:str(r.id),invoiceId:str(r.invoice_id),receiptDate:date(r.receipt_date),receivedAmount:r.received_amount,tdsAmount:r.tds_amount,receivedInr:r.received_inr,paymentMode:r.payment_mode,reference:r.reference,notes:r.notes,status:r.status,reversalDate:r.reversal_date?date(r.reversal_date):null,reversalReason:r.reversal_reason,reversedAt:r.reversed_at,createdAt:r.created_at,requestKey:r.request_key});
export const payments=(id:string)=>withTransaction(async c=>{const r=await parent(c,id,false);return {payments:(await rows(c,'SELECT * FROM invoice_payments WHERE invoice_id=? ORDER BY id DESC',[id])).map(paymentView),settlement:await ledger(c,r)};});
export const recordPayment=(id:string,v:Receipt,a:Actor)=>withTransaction(async c=>{
 const r=await parent(c,id);
 const old=(await rows(c,'SELECT * FROM invoice_payments WHERE request_key=? FOR UPDATE',[v.requestKey]))[0];
 if(old){
  if(str(old.invoice_id)!==id||date(old.receipt_date)!==v.receiptDate||cents(old.received_amount)!==cents(v.receivedAmount)||cents(old.tds_amount)!==cents(v.tdsAmount)||(old.received_inr===null)!==(v.receivedInr===null)||(v.receivedInr!==null&&cents(old.received_inr)!==cents(v.receivedInr))||old.payment_mode!==v.paymentMode||old.reference!==v.reference||old.notes!==v.notes)conflict('Receipt key already used for different request.');
  return {payment:paymentView(old),settlement:await ledger(c,r)};
 }
 await noPending(c,id);validDate(v.receiptDate,date(r.invoice_date));
 validateReceipt(v,r.currency,cents((await ledger(c,r)).balance));
 await c.execute('INSERT INTO invoice_payments(invoice_id,receipt_date,received_amount,tds_amount,received_inr,payment_mode,reference,notes,request_key) VALUES(?,?,?,?,?,?,?,?,?)',[id,v.receiptDate,v.receivedAmount,v.tdsAmount,v.receivedInr,v.paymentMode,v.reference,v.notes,v.requestKey]);
 const payment=await newId(c);await audit(c,a,'PAYMENT_RECORD','PAYMENT',payment);
 return {payment:paymentView((await rows(c,'SELECT * FROM invoice_payments WHERE id=?',[payment]))[0]),settlement:await ledger(c,r)};
});
export const reversePayment=(id:string,payment:string,v:z.infer<typeof reversalSchema>,a:Actor)=>withTransaction(async c=>{
 const r=await parent(c,id);const p=(await rows(c,'SELECT * FROM invoice_payments WHERE id=? AND invoice_id=? FOR UPDATE',[payment,id]))[0];
 if(!p)throw new AppError(404,'NOT_FOUND','Payment not found.');
 if(p.status==='REVERSED')conflict('Payment is already reversed.');
 validDate(v.reversalDate,date(p.receipt_date));
 await c.execute("UPDATE invoice_payments SET status='REVERSED',reversal_date=?,reversal_reason=?,reversed_at=CURRENT_TIMESTAMP(3) WHERE id=?",[v.reversalDate,v.reason,payment]);
 await audit(c,a,'PAYMENT_REVERSE','PAYMENT',payment);
 return {payment:paymentView((await rows(c,'SELECT * FROM invoice_payments WHERE id=?',[payment]))[0]),settlement:await ledger(c,r)};
});
async function note(c:PoolConnection,id:string,nid:string,lock=false){
 const r=(await rows(c,'SELECT * FROM adjustment_notes WHERE id=? AND invoice_id=?'+(lock?' FOR UPDATE':''),[nid,id]))[0];
 if(!r)throw new AppError(404,'NOT_FOUND','Adjustment note not found.');return r;
}
async function view(c:PoolConnection,r:Row){
 const ls=await rows(c,'SELECT * FROM adjustment_note_lines WHERE note_id=? ORDER BY id',[str(r.id)]);
 const irn=(await rows(c,'SELECT irn,ack_no,ack_at,verified_at FROM invoice_irn WHERE adjustment_note_id=?',[str(r.id)]))[0]??null;
 return {id:str(r.id),invoiceId:str(r.invoice_id),type:r.type,noteNo:r.note_no,noteDate:date(r.note_date),financialYear:r.financial_year,reason:r.reason,currency:r.currency,status:r.status,version:Number(r.version),taxableTotal:r.taxable_total,taxTotal:r.tax_total,total:r.total,input:json<Input>(r.payload),snapshot:r.issued_snapshot?json<Record<string,unknown>>(r.issued_snapshot):null,issuedAt:r.issued_at,createdAt:r.created_at,irn,lines:ls.map(l=>({id:str(l.id),invoiceLineId:str(l.invoice_line_id),description:l.description,sacCode:l.sac_code,quantity:l.quantity,gstRate:l.gst_rate,taxableAmount:l.taxable_amount,cgstAmount:l.cgst_amount,sgstUtgstAmount:l.sgst_utgst_amount,igstAmount:l.igst_amount,lineTotal:l.line_total}))};
}
async function calculate(c:PoolConnection,r:Row,v:Input,exclude:string|null=null){
 validDate(v.noteDate,date(r.invoice_date));
 const source=await rows(c,'SELECT * FROM invoice_lines WHERE invoice_id=?',[str(r.id)]);
 const prior=v.type==='CREDIT'?await rows(c,"SELECT l.* FROM adjustment_note_lines l JOIN adjustment_notes n ON n.id=l.note_id WHERE n.invoice_id=? AND n.type='CREDIT' AND n.status IN ('ISSUED','PENDING_IRN') AND n.id<>? FOR UPDATE",[str(r.id),exclude??'0']):[];
 const lines=v.lines.map(input=>{
  const s=source.find(l=>str(l.id)===input.invoiceLineId);if(!s)return invalid('Unknown original invoice line.');
  const amounts=adjustmentLine({quantity:s.quantity,taxable_amount:s.taxable_amount,cgst_amount:s.cgst_amount,sgst_utgst_amount:s.sgst_utgst_amount,igst_amount:s.igst_amount,gst_rate:s.gst_rate},input);
  if(v.type==='CREDIT'){
   const old=prior.filter(l=>str(l.invoice_line_id)===input.invoiceLineId);
   for(const [key,col] of [['taxableAmount','taxable_amount'],['cgstAmount','cgst_amount'],['sgstUtgstAmount','sgst_utgst_amount'],['igstAmount','igst_amount']] as const){
    if(old.reduce((sum,l)=>sum+cents(l[col]),0n)+cents(amounts[key])>cents(s[col]))conflict('Credit exceeds remaining original line value or tax.');
   }
   if(input.quantity&&old.reduce((sum,l)=>sum+(l.quantity?micros(l.quantity):0n),0n)+micros(input.quantity)>micros(s.quantity))conflict('Credit exceeds remaining original quantity.');
  }
  return {...input,...amounts,description:s.description as string,sacCode:s.sac_code as string|null,gstRate:s.gst_rate as string};
 });
 const taxable=lines.reduce((s,l)=>s+cents(l.taxableAmount),0n),total=lines.reduce((s,l)=>s+cents(l.lineTotal),0n);
 if(total>9999999999999999n)invalid('Adjustment total exceeds supported amount.');
 if(v.type==='CREDIT'&&total>cents((await ledger(c,r)).balance))conflict('Credit exceeds outstanding balance; refunds/advances are not supported.');
 return {lines,taxableTotal:money(taxable),taxTotal:money(total-taxable),total:money(total)};
}
type Calc=Awaited<ReturnType<typeof calculate>>;
async function saveLines(c:PoolConnection,id:string,p:Calc){
 await c.execute('DELETE FROM adjustment_note_lines WHERE note_id=?',[id]);
 for(const l of p.lines)await c.execute('INSERT INTO adjustment_note_lines(note_id,invoice_line_id,description,sac_code,quantity,taxable_amount,gst_rate,cgst_amount,sgst_utgst_amount,igst_amount,line_total) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[id,l.invoiceLineId,l.description,l.sacCode,l.quantity,l.taxableAmount,l.gstRate,l.cgstAmount,l.sgstUtgstAmount,l.igstAmount,l.lineTotal]);
}
export const previewNote=(id:string,v:Input)=>withTransaction(async c=>calculate(c,await parent(c,id),v));
export const listNotes=(id:string)=>withTransaction(async c=>{await parent(c,id,false);const rr=await rows(c,'SELECT * FROM adjustment_notes WHERE invoice_id=? ORDER BY id DESC',[id]);return Promise.all(rr.map(r=>view(c,r)));});
export const getNote=(id:string,nid:string)=>withTransaction(async c=>{await parent(c,id,false);return view(c,await note(c,id,nid));});
function version(r:Row,etag:string|undefined){if(etag!==`"${r.version}"`)throw new AppError(412,'VERSION_CONFLICT','Refresh adjustment note.');}
export const saveNote=(id:string,nid:string|null,v:Input,etag:string|undefined,a:Actor)=>withTransaction(async c=>{
 const r=await parent(c,id);if(nid){const n=await note(c,id,nid,true);version(n,etag);if(n.status!=='DRAFT')conflict('Only draft notes may be edited.');}
 const p=await calculate(c,r,v,nid);
 const args=[v.type,v.noteDate,financialYear(v.noteDate),v.reason,r.currency,p.taxableTotal,p.taxTotal,p.total,JSON.stringify(v)];
 if(nid)await c.execute('UPDATE adjustment_notes SET type=?,note_date=?,financial_year=?,reason=?,currency=?,taxable_total=?,tax_total=?,total=?,payload=?,version=version+1 WHERE id=?',[...args,nid]);
 else{await c.execute('INSERT INTO adjustment_notes(type,note_date,financial_year,reason,currency,taxable_total,tax_total,total,payload,invoice_id) VALUES(?,?,?,?,?,?,?,?,?,?)',[...args,id]);nid=await newId(c);}
 await saveLines(c,nid,p);await audit(c,a,'NOTE_DRAFT_SAVE','ADJUSTMENT_NOTE',nid);return view(c,await note(c,id,nid));
});
export const issueNote=(id:string,nid:string,etag:string|undefined,a:Actor)=>withTransaction(async c=>{
 const r=await parent(c,id),n=await note(c,id,nid,true);
 if(n.status!=='DRAFT')return view(c,n);
 version(n,etag);await noPending(c,id);
 const v=json<Input>(n.payload),p=await calculate(c,r,v,nid);
 const billing=billingSchema.safeParse(json((await rows(c,'SELECT payload FROM billing_settings WHERE id=1 FOR UPDATE'))[0]?.payload));
 const tax=taxSchema.safeParse(json((await rows(c,'SELECT payload FROM tax_settings WHERE id=1 FOR UPDATE'))[0]?.payload));
 if(!billing.success||billing.data.financialYear!==financialYear(v.noteDate)||!tax.success||tax.data.irnApplicability==='PENDING_CONFIRMATION')throw new AppError(409,'TAX_CONFIGURATION_REQUIRED','Approved current financial year and IRN settings required.');
 const b=billing.data,t=tax.data,kind=v.type==='CREDIT'?'CREDIT_NOTE':'DEBIT_NOTE',prefix=v.type==='CREDIT'?b.creditNotePrefix:b.debitNotePrefix;
 if(new Set([b.invoicePrefix,b.creditNotePrefix,b.debitNotePrefix]).size!==3)conflict('Invoice, credit and debit prefixes must be distinct.');
 await c.execute('INSERT INTO document_sequences(document_type,financial_year,prefix,next_number,last_issued_number) VALUES(?,?,?,?,NULL) ON DUPLICATE KEY UPDATE id=id',[kind,b.financialYear,prefix,b.startingNumber]);
 const seq=(await rows(c,'SELECT CAST(next_number AS CHAR) AS next_number,prefix,last_issued_number FROM document_sequences WHERE document_type=? AND financial_year=? FOR UPDATE',[kind,b.financialYear]))[0];
 const next=BigInt(seq.next_number);
 if(seq.prefix!==prefix||(seq.last_issued_number!==null&&next<=BigInt(seq.last_issued_number)))conflict('Adjustment numbering continuity conflict.');
 if(seq.last_issued_number!==null){
  const old=(await rows(c,'SELECT issued_snapshot FROM adjustment_notes WHERE type=? AND financial_year=? AND note_no IS NOT NULL ORDER BY id LIMIT 1',[v.type,b.financialYear]))[0];
  const previous=old?json<{billing:{padding:number;startingNumber:number}}>(old.issued_snapshot).billing:null;
  if(!previous||previous.padding!==b.padding||previous.startingNumber!==b.startingNumber)conflict('Issued adjustment series padding and start are locked.');
 }
 const number=formatInvoiceNumber(prefix,b.financialYear,next,b.padding);
 if((await rows(c,'SELECT id FROM invoices WHERE financial_year=? AND invoice_no=?',[b.financialYear,number])).length)conflict('Document number already exists.');
 const original=json<Record<string,unknown>>(r.issued_snapshot);
 const snapshot={...original,billing:b,noteTax:t,originalInvoiceNo:r.invoice_no,originalInvoiceDate:date(r.invoice_date),taxTreatment:r.tax_treatment,placeOfSupply:r.place_of_supply,fxRate:r.fx_rate,fxRateDate:r.fx_rate_date?date(r.fx_rate_date):null,totalInr:inr(cents(p.total),r.fx_rate)};
 const status=t.irnApplicability==='APPLICABLE'?'PENDING_IRN':'ISSUED';
 await saveLines(c,nid,p);
 await c.execute('UPDATE adjustment_notes SET status=?,note_no=?,issued_snapshot=?,taxable_total=?,tax_total=?,total=?,issued_at=CURRENT_TIMESTAMP(3),version=version+1 WHERE id=?',[status,number,JSON.stringify(snapshot),p.taxableTotal,p.taxTotal,p.total,nid]);
 await c.execute('UPDATE document_sequences SET next_number=?,last_issued_number=? WHERE document_type=? AND financial_year=?',[(next+1n).toString(),next.toString(),kind,b.financialYear]);
 if(status==='ISSUED')await ensureAdjustmentDocument(c,nid);
 await audit(c,a,'NOTE_ISSUE','ADJUSTMENT_NOTE',nid);return view(c,await note(c,id,nid));
});
export const attachNoteIrn=(id:string,nid:string,v:z.infer<typeof irnSchema>,etag:string|undefined,a:Actor)=>withTransaction(async c=>{
 const r=await parent(c,id),n=await note(c,id,nid,true);version(n,etag);
 if(n.status!=='PENDING_IRN')conflict('Note is not awaiting IRN.');
 if(n.type==='CREDIT'&&cents(n.total)>cents((await ledger(c,r)).balance))conflict('Credit exceeds outstanding balance.');
 const s=json<{company:{gstin:string};customer:{gstin:string|null};totalInr:string}>(n.issued_snapshot);
 verifyConfiguredQr(v.signedQr,{irn:v.irn,invoiceNo:n.note_no,date:date(n.note_date),seller:s.company.gstin,buyer:s.customer.gstin,total:s.totalInr,documentType:n.type==='CREDIT'?'CRN':'DBN'});
 if(Date.parse(v.ackAt)>Date.now()+60000||v.ackAt.slice(0,10)<date(n.note_date))invalid('Invalid acknowledgment date.');
 const qr=await QRCode.toBuffer(v.signedQr,{width:400,margin:4,errorCorrectionLevel:'M'});
 await c.execute('INSERT INTO invoice_irn(adjustment_note_id,irn,ack_no,ack_at,signed_qr,signed_response,qr_image,verified_by) VALUES(?,?,?,?,?,?,?,?)',[nid,v.irn.toLowerCase(),v.ackNo,new Date(v.ackAt).toISOString().slice(0,19).replace('T',' '),v.signedQr,v.signedResponse,qr,a.userId]);
 await c.execute("UPDATE adjustment_notes SET status='ISSUED',version=version+1 WHERE id=?",[nid]);await ensureAdjustmentDocument(c,nid);await audit(c,a,'NOTE_IRN_VERIFY','ADJUSTMENT_NOTE',nid);return view(c,await note(c,id,nid));
});
export async function ensureAdjustmentDocument(c:PoolConnection,nid:string){
 const n=(await rows(c,'SELECT * FROM adjustment_notes WHERE id=? FOR UPDATE',[nid]))[0];
 if(!n)throw new AppError(404,'NOT_FOUND','Adjustment note not found.');
 if(n.status!=='ISSUED')conflict('Final PDF requires released note.');
 const old=(await rows(c,'SELECT id,bytes,file_hash FROM invoice_documents WHERE adjustment_note_id=?',[nid]))[0];
 if(old){if(createHash('sha256').update(old.bytes).digest('hex')!==old.file_hash)throw new AppError(500,'PDF_GENERATION_FAILED','Stored document integrity check failed.');return {id:str(old.id),bytes:old.bytes as Buffer,hash:str(old.file_hash)};}
 const d=await view(c,n),s=d.snapshot!,company=s.company as {logoAssetId:string|null;signatureAssetId:string|null};
 const sum=(key:'cgstAmount'|'sgstUtgstAmount'|'igstAmount')=>money(d.lines.reduce((a,l)=>a+cents(l[key]),0n));
 const asset=async(id:string|null)=>id?(await rows(c,'SELECT bytes FROM company_assets WHERE id=?',[id]))[0]?.bytes as Buffer|undefined:undefined;
 const qr=(await rows(c,'SELECT qr_image FROM invoice_irn WHERE adjustment_note_id=?',[nid]))[0]?.qr_image as Buffer|undefined;
 const bytes=await makeInvoicePdf({documentLabel:n.type==='CREDIT'?'Credit note':'Debit note',originalInvoiceNo:s.originalInvoiceNo,originalInvoiceDate:s.originalInvoiceDate,invoiceNo:d.noteNo,invoiceDate:d.noteDate,dueDate:null,financialYear:d.financialYear,documentType:n.type,currency:d.currency,fxRate:s.fxRate,fxRateDate:s.fxRateDate,placeOfSupply:s.placeOfSupply,taxTreatment:s.taxTreatment,poReference:null,periodStart:null,periodEnd:null,notes:d.reason,terms:null,snapshot:s,lines:d.lines.map((l,i)=>({...l,lineNo:i+1,quantity:l.quantity??'Value adjustment',unit:'',unitRate:'',discountAmount:'0.00'})),totals:{subtotal:d.taxableTotal,discountTotal:'0.00',taxableTotal:d.taxableTotal,cgstTotal:sum('cgstAmount'),sgstUtgstTotal:sum('sgstUtgstAmount'),igstTotal:sum('igstAmount'),roundOff:'0.00',grandTotal:d.total,totalInr:s.totalInr},irn:d.irn},await asset(company.logoAssetId),await asset(company.signatureAssetId),qr);
 const hash=createHash('sha256').update(bytes).digest('hex');
 await c.execute('INSERT INTO invoice_documents(adjustment_note_id,document_type,bytes,file_hash) VALUES(?,?,?,?)',[nid,n.type==='CREDIT'?'CREDIT_NOTE':'DEBIT_NOTE',bytes,hash]);
 return {id:await newId(c),bytes,hash};
}
export const noteDocument=(id:string,nid:string)=>withTransaction(async c=>{
 await parent(c,id,false);const n=await note(c,id,nid);
 if(n.status!=='ISSUED')conflict('Final PDF requires released note.');
 const doc=(await rows(c,'SELECT id,bytes,file_hash FROM invoice_documents WHERE adjustment_note_id=?',[nid]))[0];
 if(!doc)throw new AppError(404,'NOT_FOUND','Final PDF unavailable.');
 if(createHash('sha256').update(doc.bytes).digest('hex')!==doc.file_hash)throw new AppError(500,'PDF_GENERATION_FAILED','Stored document integrity check failed.');
 return {id:str(doc.id),bytes:doc.bytes as Buffer,hash:str(doc.file_hash)};
});
