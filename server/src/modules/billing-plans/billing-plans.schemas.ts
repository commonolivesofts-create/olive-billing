import { z } from 'zod';
import { masterId } from '../masters/masters.schemas.js';
import { draftLineSchema } from '../invoices/invoice.schemas.js';
import { periodAt } from './schedule.js';
import { calculate } from '../invoices/calculation.js';

export const civilDate = z.iso.date().refine(v => v >= '1000-01-01' && v <= '9998-12-31');
const text = (length: number) => z.string().trim().min(1).max(length);
const decimal = z.string().regex(/^\d{1,14}(?:\.\d{1,6})?$/).refine(v => Number(v) > 0);
export const planSchema = z.strictObject({
  active: z.boolean().default(true),
  customerId: masterId,
  name: text(200),
  contractRef: text(200).nullable(),
  startDate: civilDate,
  endDate: civilDate.nullable(),
  frequency: z.enum(['MONTHLY', 'QUARTERLY', 'YEARLY']),
  billingTiming: z.enum(['ADVANCE', 'ARREARS']),
  currency: z.string().regex(/^[A-Z]{3}$/),
  dueDays: z.number().int().min(0).max(365),
  taxTreatment: z.enum(['NON_GST', 'DOMESTIC', 'LUT_WITHOUT_IGST', 'IGST_PAID']),
  placeOfSupply: text(100).nullable(),
  bankAccountId: masterId.nullable(),
  previousInvoiceReference: text(200).nullable(),
  lines: z.array(draftLineSchema).min(1).max(40),
}).superRefine((v, ctx) => {
  if (v.endDate && v.endDate < v.startDate) ctx.addIssue({code:'custom',path:['endDate'],message:'End date must not precede start date.'});
  try { periodAt({...v,anchorDate:v.startDate},v.startDate); }
  catch { ctx.addIssue({code:'custom',path:['startDate'],message:'Invalid billing calendar.'}); }
  try { calculate(v.lines.map(l=>({...l,gstRate:'0'})), 'NONE', null); }
  catch { ctx.addIssue({code:'custom',path:['lines'],message:'Invalid quantities, discounts or amounts.'}); }
  if (v.taxTreatment !== 'NON_GST' && v.lines.some(l=>!l.taxRateId)) ctx.addIssue({code:'custom',path:['lines'],message:'GST plans require tax rate selection on each line.'});
  if (v.taxTreatment === 'DOMESTIC' && !v.placeOfSupply) ctx.addIssue({code:'custom',path:['placeOfSupply'],message:'Domestic GST requires place of supply.'});
});
export type PlanInput = z.infer<typeof planSchema>;
const positive = (max:number)=>z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(max));
const listFields={page:positive(1000000).default(1),limit:positive(100).default(25)};
export const planListSchema=z.strictObject({...listFields,search:z.string().trim().max(200).default(''),customerId:masterId.optional(),status:z.enum(['ACTIVE','PAUSED','COMPLETED','RENEWED','all']).default('all'),dueFrom:civilDate.optional(),dueTo:civilDate.optional()}).refine(v=>!v.dueFrom||!v.dueTo||v.dueFrom<=v.dueTo,{path:['dueTo'],message:'Invalid date range.'});
export const chainSchema=z.strictObject({...listFields,periodFrom:civilDate.optional(),periodTo:civilDate.optional(),invoiceStatus:z.enum(['DRAFT','PENDING_IRN','ISSUED','CANCELLED']).optional()}).refine(v=>!v.periodFrom||!v.periodTo||v.periodFrom<=v.periodTo,{path:['periodTo'],message:'Invalid date range.'});
export const projectionSchema=z.strictObject({through:civilDate.optional(),cursor:civilDate.optional(),limit:positive(100).default(25)});
export const eventSchema=z.strictObject({ ...listFields });
export const generateSchema=z.strictObject({periodStart:civilDate,fxRate:decimal.nullable().default(null),fxRateDate:civilDate.nullable().default(null),confirmPartialFullRate:z.boolean().default(false)});
export type GenerateInput=z.infer<typeof generateSchema>;
export const lifecycleSchema=z.strictObject({effectiveDate:civilDate,reason:text(500)});
export const renewSchema=z.strictObject({effectiveDate:civilDate,reason:text(500),plan:planSchema});
export const duplicateSchema=z.strictObject({invoiceDate:civilDate,dueDate:civilDate,fxRate:decimal.nullable(),fxRateDate:civilDate.nullable()});
