import { z } from 'zod';
import { masterId } from '../masters/masters.schemas.js';
const date = z.iso.date().refine(v => v >= '1000-01-01' && v <= '9998-12-31');
const text = (n:number) => z.string().trim().min(1).max(n);
const decimal = (n:number) => z.string().regex(new RegExp(`^\\d{1,${n}}(?:\\.\\d{1,6})?$`));
export const draftLineSchema = z.strictObject({serviceId:masterId.nullable(),description:text(2000),sacCode:z.string().regex(/^\d{4,6}$/).nullable(),unit:text(50),quantity:decimal(12).refine(v=>Number(v)>0),unitRate:decimal(14),discountAmount:decimal(14),taxRateId:masterId.nullable()});
export const draftSchema = z.strictObject({
 customerId: masterId, documentType: z.enum(['ONE_TIME','BILLING_PERIOD']),
 invoiceDate: date, dueDate: date, poReference: text(200).nullable(),
 periodStart: date.nullable(), periodEnd: date.nullable(), currency: z.string().regex(/^[A-Z]{3}$/),
 fxRate: decimal(14).refine(v=>Number(v)>0).nullable(), fxRateDate: date.nullable().default(null), placeOfSupply: text(100).nullable(),
 taxTreatment: z.enum(["NON_GST","DOMESTIC","LUT_WITHOUT_IGST","IGST_PAID"]), bankAccountId: masterId.nullable(), notes: text(2000).nullable(), terms: text(2000).nullable(),
 lines: z.array(draftLineSchema).max(100)
}).superRefine((v,ctx)=>{
 if(v.currency==="INR" ? v.fxRate!==null||v.fxRateDate!==null : !v.fxRate||!v.fxRateDate||v.fxRateDate>v.invoiceDate) ctx.addIssue({code:"custom",path:["fxRate"],message:"Foreign currency requires positive rate and rate date no later than invoice date; INR requires neither"});
 if(v.dueDate<v.invoiceDate) ctx.addIssue({code:'custom',path:['dueDate'],message:'Due date precedes invoice date'});
 if((v.periodStart===null)!==(v.periodEnd===null) || (v.periodStart && v.periodEnd && v.periodStart>v.periodEnd) || (v.documentType==='BILLING_PERIOD' && !v.periodStart)) ctx.addIssue({code:'custom',path:['periodStart'],message:'Valid billing period required'});
});
export type Draft = z.infer<typeof draftSchema>;
export function financialYear(date:string):string { const y=Number(date.slice(0,4))-(Number(date.slice(5,7))<4?1:0); return `${y}-${String(y+1).slice(-2)}`; }
export const listSchema = z.strictObject({page:z.coerce.number().int().min(1).max(1000000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25),search:z.string().max(200).default(''),customerId:masterId.optional(),dateFrom:date.optional(),dateTo:date.optional(),financialYear:z.string().regex(/^\d{4}-\d{2}$/).optional(),status:z.enum(['DRAFT','PENDING_IRN','ISSUED','CANCELLED']).optional(),paymentStatus:z.enum(['UNPAID','PARTIAL','PAID','NOT_APPLICABLE']).optional()});

export const cancelSchema=z.strictObject({reason:text(500),cancellationReference:text(100).nullable().default(null)});
export const irnSchema=z.strictObject({irn:z.string().regex(/^[a-fA-F0-9]{64}$/),ackNo:z.string().regex(/^\d{1,40}$/),ackAt:z.iso.datetime(),signedQr:text(10000),signedResponse:text(30000),verifiedAgainstApprovedIrp:z.literal(true)});
export const emailInvoiceSchema=z.strictObject({deliveryKey:z.uuid(),to:z.email().max(254),cc:z.array(z.email().max(254)).max(5).default([]),subject:text(200).refine(v=>!/[\r\n]/.test(v)),message:z.string().max(5000)});
