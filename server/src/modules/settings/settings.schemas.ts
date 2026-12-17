import { z } from 'zod';
const str = (n:number) => z.string().trim().min(1).max(n);
const optional = (n:number) => z.string().trim().max(n).nullable();
const email = z.email().max(254);
const gstin = z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/);
const pan = z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/);
export const companySchema = z.strictObject({
 legalName:str(200), billingAddress:str(1000), state:str(100), pin:str(16), country:z.string().regex(/^[A-Z]{2}$/),
 gstRegistrationStatus:z.enum(['REGISTERED','UNREGISTERED']), gstin:gstin.nullable(), pan:pan.nullable(), cin:optional(21),
 email, phone:optional(30), logoAssetId:z.string().regex(/^[1-9][0-9]*$/).nullable(), signatureAssetId:z.string().regex(/^[1-9][0-9]*$/).nullable(),
}).superRefine((v,ctx)=>{
 if(v.gstRegistrationStatus==='REGISTERED'&&!v.gstin)ctx.addIssue({code:'custom',path:['gstin'],message:'GSTIN is required'});
 if(v.country==='IN'&&!/^\d{6}$/.test(v.pin))ctx.addIssue({code:'custom',path:['pin'],message:'Six-digit PIN required'});
 if(v.gstin&&v.pan&&v.gstin.slice(2,12)!==v.pan)ctx.addIssue({code:'custom',path:['pan'],message:'PAN does not match GSTIN'});
});
const prefix=z.string().regex(/^[A-Z0-9/-]{1,12}$/);
export const billingSchema=z.strictObject({
 financialYear:z.string().regex(/^20\d{2}-\d{2}$/), invoicePrefix:prefix, startingNumber:z.number().int().min(1).max(999999999),padding:z.number().int().min(1).max(9),
 creditNotePrefix:prefix,debitNotePrefix:prefix,dueDays:z.number().int().min(0).max(365),currency:z.string().regex(/^[A-Z]{3}$/),
 terms:z.string().max(4000),notes:z.string().max(4000),invoiceFooter:z.string().max(2000)
}).superRefine((v,ctx)=>{
 const yr=Number(v.financialYear.slice(2,4));if(Number(v.financialYear.slice(5))!==(yr+1)%100)ctx.addIssue({code:'custom',path:['financialYear'],message:'Invalid financial year'});
 for(const key of ['invoicePrefix','creditNotePrefix','debitNotePrefix'] as const){if(v[key].length+1+7+1+Math.max(v.padding,String(v.startingNumber).length)>16)ctx.addIssue({code:'custom',path:[key],message:'Generated number exceeds 16 characters'});}
});
export const bankSchema=z.strictObject({
 bankName:str(150),accountHolder:str(200),accountNumber:z.string().regex(/^[0-9]{6,34}$/),ifsc:z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),
 swift:optional(11),branch:str(150),upiId:optional(100),isDefault:z.boolean()
});
export const taxSchema=z.strictObject({
 irnApplicability:z.enum(['PENDING_CONFIRMATION','APPLICABLE','NOT_APPLICABLE']),lutReference:optional(100),
 lutValidFrom:z.iso.date().nullable(),lutValidTo:z.iso.date().nullable(),
 exportTaxTreatment:z.enum(['PENDING_CONFIRMATION','LUT_WITHOUT_IGST','IGST_PAID','NOT_APPLICABLE'])
}).superRefine((v,ctx)=>{
 if(v.exportTaxTreatment==='LUT_WITHOUT_IGST'&&(!v.lutReference||!v.lutValidFrom||!v.lutValidTo))ctx.addIssue({code:'custom',path:['lutReference'],message:'LUT reference and dates required'});
 if(v.lutValidFrom&&v.lutValidTo&&v.lutValidFrom>v.lutValidTo)ctx.addIssue({code:'custom',path:['lutValidTo'],message:'End date precedes start date'});
});
export const emailSchema=z.strictObject({host:str(253),port:z.number().int().min(1).max(65535),encryption:z.enum(['STARTTLS','TLS']),username:str(254),password:z.string().min(1).max(1024).optional(),fromName:str(150),fromEmail:email});
export const recipientSchema=z.strictObject({recipient:email});
