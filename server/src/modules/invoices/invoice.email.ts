import {ensureAdjustmentDocument} from '../settlements/settlements.repository.js';
import nodemailer from 'nodemailer';
import {withTransaction} from '../../database/transaction.js';
import type {RowDataPacket} from 'mysql2/promise';
import {AppError} from '../../utils/app-error.js';
import {parseJson} from '../settings/settings.repository.js';
import {decryptSecret} from '../settings/settings.crypto.js';
import {emailSchema} from '../settings/settings.schemas.js';
import {emailInvoiceSchema} from './invoice.schemas.js';
import {ensureDocument,conflict} from './invoices.repository.js';
import type {z} from 'zod';
type Email=z.infer<typeof emailInvoiceSchema>;
export function smtpOptions(config:z.infer<typeof emailSchema>,password:string){
 return {host:config.host,port:config.port,secure:config.encryption==='TLS',requireTLS:config.encryption==='STARTTLS',auth:{user:config.username,pass:password},tls:{rejectUnauthorized:true},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true};
}
const target=(note:boolean)=>note?{table:"adjustment_notes",field:"adjustment_note_id",number:"note_no",entity:"ADJUSTMENT_NOTE",label:"Adjustment"}:{table:"invoices",field:"invoice_id",number:"invoice_no",entity:"INVOICE",label:"Invoice"};
export async function emailHistory(id:string,note=false){
 const t=target(note);
 return withTransaction(async c=>{
  const [invoices]=await c.execute<RowDataPacket[]>(`SELECT id FROM ${t.table} WHERE id=?`,[id]);if(!invoices.length)throw new AppError(404,'NOT_FOUND','Invoice not found.');
  const [rows]=await c.execute<RowDataPacket[]>('SELECT CAST(id AS CHAR) AS id,delivery_key AS deliveryKey,to_email AS `to`,cc_email AS cc,subject,status,created_at AS createdAt,sent_at AS sentAt,error_message AS errorMessage,provider_message_id AS providerMessageId FROM invoice_emails WHERE '+t.field+'=? ORDER BY id DESC LIMIT 100',[id]);
  return rows.map(r=>({...r,cc:typeof r.cc==='string'?JSON.parse(r.cc):r.cc}));
 });
}
export async function deliverInvoice(id:string,input:Email,actor:{userId:string;requestId:string},note=false){
 const t=target(note);
 // Persist the attempt before sending. Do not hold a DB transaction across SMTP.
 // Repeating a key returns its recorded outcome and never re-sends automatically.
 const result=await withTransaction(async c=>{
  const [invoice]=await c.execute<RowDataPacket[]>(`SELECT status,${t.number} FROM ${t.table} WHERE id=? FOR UPDATE`,[id]);
  if(!invoice.length)throw new AppError(404,'NOT_FOUND','Invoice not found.');
  const [existing]=await c.execute<RowDataPacket[]>('SELECT invoice_id,adjustment_note_id,status,to_email,cc_email,subject,body FROM invoice_emails WHERE delivery_key=?',[input.deliveryKey]);
  if(existing.length){
   const e=existing[0];if(String(e[t.field])!==id||e.to_email!==input.to||e.subject!==input.subject||e.body!==input.message||JSON.stringify(typeof e.cc_email==='string'?JSON.parse(e.cc_email):e.cc_email)!==JSON.stringify(input.cc))conflict('Delivery key already used for a different request.');
   return {existing:true as const,status:String(e.status)};
  }
  if(invoice[0].status!=='ISSUED')conflict('Only released invoices may be emailed.');
  const [inflight]=await c.execute<RowDataPacket[]>("SELECT id FROM invoice_emails WHERE "+t.field+"=? AND status IN ('PENDING','UNKNOWN') FOR UPDATE",[id]);
  if(inflight.length)conflict('Previous email attempt outcome must be reconciled before resending.');
  const [smtp]=await c.execute<RowDataPacket[]>('SELECT payload,encrypted_password FROM email_settings WHERE id=1');
  if(!smtp[0]?.encrypted_password)throw new AppError(422,'VALIDATION_ERROR','Saved SMTP settings and password required.');
  const config=emailSchema.parse(parseJson(smtp[0].payload));const password=decryptSecret(smtp[0].encrypted_password);
  const document=await (note?ensureAdjustmentDocument(c,id):ensureDocument(c,id));
  await c.execute("INSERT INTO invoice_emails("+t.field+",document_id,delivery_key,to_email,cc_email,subject,body,status) VALUES(?,?,?,?,?,?,?,'PENDING')",[id,document.id,input.deliveryKey,input.to,JSON.stringify(input.cc),input.subject,input.message]);
  await c.execute('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,request_id,details) VALUES(?,?,?,?,?,NULL)',[actor.userId,t.entity+'_EMAIL_ATTEMPT',t.entity,id,actor.requestId]);
  return {existing:false as const,config,password,document,number:String(invoice[0][t.number])};
 });
 if(result.existing)return {deliveryKey:input.deliveryKey,status:result.status};
 let providerMessageId:string|null=null;
 let status='UNKNOWN',error:string|null='SMTP outcome uncertain; reconcile before retry.';
 const transport=nodemailer.createTransport(smtpOptions(result.config,result.password));
 try{
  const info=await transport.sendMail({from:{name:result.config.fromName,address:result.config.fromEmail},to:input.to,cc:input.cc,subject:input.subject,text:input.message,attachments:[{filename:t.label+'-'+result.number.replace(/[^A-Z0-9-]/gi,'-')+'.pdf',content:result.document.bytes,contentType:'application/pdf'}]});
  providerMessageId=typeof info.messageId==='string'?info.messageId.slice(0,254):null;
  if(info.rejected.length===0&&info.accepted.length>0){status='SENT';error=null;}
  else{status='UNKNOWN';error='SMTP partially accepted recipients; reconcile before retry.';}
 }catch(e){
  const smtpError=e as {responseCode?:number;command?:string;code?:string};
  // A definite 4xx/5xx SMTP refusal is safe to record as failed. Timeouts/disconnects after DATA are not.
  if(smtpError.responseCode&&smtpError.responseCode>=400&&smtpError.responseCode<600){status='FAILED';error='SMTP rejected the message.';}
  else if(smtpError.code==='EAUTH'||smtpError.command==='CONN'){status='FAILED';error='SMTP connection or authentication failed.';}
 }finally{transport.close();}
 await withTransaction(async c=>{await c.execute("UPDATE invoice_emails SET status=?,error_message=?,provider_message_id=?,sent_at=IF(?='SENT',CURRENT_TIMESTAMP(3),NULL) WHERE delivery_key=? AND status='PENDING'",[status,error,providerMessageId,status,input.deliveryKey]);});
 return {deliveryKey:input.deliveryKey,status};
}

/** Manual operator reconciliation after checking SMTP-provider evidence. Never auto-retry ambiguous sends. */
export async function reconcileEmail(id:string,key:string,input:{status:'SENT'|'FAILED';reason:string},actor:{userId:string;requestId:string},note=false){
 const t=target(note);
 return withTransaction(async c=>{
  const [r]=await c.execute<RowDataPacket[]>("SELECT status,created_at FROM invoice_emails WHERE "+t.field+"=? AND delivery_key=? FOR UPDATE",[id,key]);
  if(!r.length)throw new AppError(404,'NOT_FOUND','Email attempt not found.');
  if(r[0].status!=='UNKNOWN'&&r[0].status!=='PENDING')conflict('Only uncertain attempts may be reconciled.');
  if(r[0].status==='PENDING'&&Date.now()-Date.parse(String(r[0].created_at).replace(' ','T')+'Z')<300000)conflict('Wait for the active delivery attempt to finish.');
  await c.execute("UPDATE invoice_emails SET status=?,error_message=?,sent_at=IF(?='SENT',CURRENT_TIMESTAMP(3),NULL) WHERE delivery_key=?",[input.status,input.reason,input.status,key]);
  await c.execute('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,request_id,details) VALUES(?,?,?,?,?,?)',[actor.userId,t.entity+'_EMAIL_RECONCILE',t.entity,id,actor.requestId,JSON.stringify({deliveryKey:key,status:input.status,reason:input.reason})]);
  return {deliveryKey:key,status:input.status};
 });
}
