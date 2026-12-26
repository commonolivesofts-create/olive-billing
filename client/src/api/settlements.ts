import { z } from "zod";
import { apiGet, apiRequest } from "./client";
import { downloadPrivatePdf } from "./invoices";
import { masterIdSchema } from "./masters.schemas";
import { emailAttemptSchema, emailSendInputSchema, emailSendResultSchema, emailReconcileInputSchema, invoiceIrnInputSchema } from "./invoices.schemas";
const money = z.string().regex(/^\d+(?:\.\d+)?$/);
const amount = z.string().regex(/^\d{1,14}(?:\.\d{1,2})?$/);
export const modes = ["BANK_TRANSFER","CASH","CHEQUE","UPI","CARD","OTHER"] as const;
export const receiptSchema = z.strictObject({requestKey:z.uuid(),receiptDate:z.iso.date(),receivedAmount:amount,tdsAmount:amount,receivedInr:amount.nullable(),paymentMode:z.enum(modes),reference:z.string().trim().min(1).max(200).nullable(),notes:z.string().trim().min(1).max(2000).nullable()});
export const settlementSchema = z.object({creditTotal:money,debitTotal:money,receivedTotal:money,tdsTotal:money,balance:money.nullable(),paymentStatus:z.enum(["UNPAID","PARTIAL","PAID","NOT_APPLICABLE"]),overdue:z.boolean()});
const payment = receiptSchema.extend({id:z.string(),invoiceId:z.string(),status:z.enum(["ACTIVE","REVERSED"]),reversalDate:z.string().nullable(),reversalReason:z.string().nullable(),reversedAt:z.string().nullable(),createdAt:z.string()});
const result = z.object({payment,settlement:settlementSchema});
export const noteInput = z.strictObject({type:z.enum(["CREDIT","DEBIT"]),noteDate:z.iso.date(),reason:z.string().trim().min(1).max(500),lines:z.array(z.strictObject({invoiceLineId:masterIdSchema,quantity:z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/).refine(v=>Number(v)>0).nullable(),taxableAmount:amount.refine(v=>Number(v)>0).nullable(),adjustTax:z.boolean()}).refine(v=>(v.quantity===null)!==(v.taxableAmount===null))).min(1).max(100)}).refine(v=>new Set(v.lines.map(l=>l.invoiceLineId)).size===v.lines.length);
export type NoteInput=z.infer<typeof noteInput>;
const totals=z.object({taxableTotal:money,taxTotal:money,total:money});
const line=z.object({invoiceLineId:z.string(),description:z.string(),taxableAmount:money,cgstAmount:money,sgstUtgstAmount:money,igstAmount:money,lineTotal:money});
const preview=totals.extend({lines:z.array(line)});
const note=preview.extend({id:z.string(),invoiceId:z.string(),type:z.enum(["CREDIT","DEBIT"]),noteNo:z.string().nullable(),noteDate:z.string(),reason:z.string(),status:z.enum(["DRAFT","PENDING_IRN","ISSUED"]),version:z.number(),input:noteInput});
export type Note=z.infer<typeof note>;
const base=(id:string)=>`/invoices/${masterIdSchema.parse(id)}`;
const path=(id:string,n:string)=>`${base(id)}/notes/${masterIdSchema.parse(n)}`;
function version(etag:string|null){if(!etag)throw new Error("Missing note version; reload first.");return etag;}
export const settlements={
 payments:(id:string,signal?:AbortSignal)=>apiGet(base(id)+"/payments",z.object({payments:z.array(payment),settlement:settlementSchema}),{signal}),
 record:(id:string,body:unknown)=>apiRequest(base(id)+"/payments",result,{method:"POST",body:receiptSchema.parse(body)}),
 reverse:(id:string,p:string,body:unknown)=>apiRequest(base(id)+`/payments/${masterIdSchema.parse(p)}/reverse`,result,{method:"POST",body:z.strictObject({reversalDate:z.iso.date(),reason:z.string().trim().min(1).max(500)}).parse(body)}),
 notes:(id:string,signal?:AbortSignal)=>apiGet(base(id)+"/notes",z.array(note),{signal}),
 detail:(id:string,n:string)=>apiGet(path(id,n),note),
 preview:(id:string,body:NoteInput)=>apiRequest(base(id)+"/notes/preview",preview,{method:"POST",body:noteInput.parse(body)}),
 save:(id:string,body:NoteInput,n?:string,etag?:string|null)=>apiRequest(n?path(id,n):base(id)+"/notes",note,{method:n?"PUT":"POST",body:noteInput.parse(body),...(n?{ifMatch:version(etag??null)}:{})}),
 issue:(id:string,n:string,etag:string|null)=>apiRequest(path(id,n)+"/issue",note,{method:"POST",body:{},ifMatch:version(etag)}),
 irn:(id:string,n:string,etag:string|null,body:unknown)=>apiRequest(path(id,n)+"/irn",note,{method:"POST",body:invoiceIrnInputSchema.parse(body),ifMatch:version(etag)}),
 pdf:(id:string,n:string)=>downloadPrivatePdf(path(id,n)+"/pdf?download=1"),
 emails:(id:string,n:string)=>apiGet(path(id,n)+"/emails",emailAttemptSchema.array()),
 send:(id:string,n:string,body:unknown)=>apiRequest(path(id,n)+"/emails",emailSendResultSchema,{method:"POST",body:emailSendInputSchema.parse(body)}),
 reconcile:(id:string,n:string,key:string,body:unknown)=>apiRequest(path(id,n)+`/emails/${z.uuid().parse(key)}/reconcile`,emailSendResultSchema,{method:"POST",body:emailReconcileInputSchema.parse(body)}),
};
