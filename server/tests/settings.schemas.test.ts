import {describe,it,expect} from 'vitest';
import {companySchema,billingSchema,bankSchema,taxSchema,emailSchema,recipientSchema} from '../src/modules/settings/settings.schemas.js';
const company={legalName:'Example',billingAddress:'Street',state:'Maharashtra',pin:'411001',country:'IN',gstRegistrationStatus:'REGISTERED',gstin:'27ABCDE1234F1Z5',pan:'ABCDE1234F',cin:null,email:'test@example.com',phone:null,logoAssetId:null,signatureAssetId:null};
const billing={financialYear:'2026-27',invoicePrefix:'INV',startingNumber:1,padding:4,creditNotePrefix:'CN',debitNotePrefix:'DN',dueDays:30,currency:'INR',terms:'',notes:'',invoiceFooter:''};
const bank={bankName:'Bank',accountHolder:'Example',accountNumber:'0123456789',ifsc:'ABCD0123456',swift:null,branch:'Pune',upiId:null,isDefault:true};
const tax={irnApplicability:'PENDING_CONFIRMATION',lutReference:null,lutValidFrom:null,lutValidTo:null,exportTaxTreatment:'PENDING_CONFIRMATION'};
const email={host:'smtp.example.com',port:587,encryption:'STARTTLS',username:'test@example.com',fromName:'Example',fromEmail:'test@example.com'};
describe('P03 settings request validation',()=>{
 it('validates company GST/PAN/PIN and rejects unknown fields',()=>{expect(companySchema.safeParse(company).success).toBe(true);expect(companySchema.safeParse({...company,pin:'12'}).success).toBe(false);expect(companySchema.safeParse({...company,pan:'ABCDE1234G'}).success).toBe(false);expect(companySchema.safeParse({...company,unexpected:true}).success).toBe(false);});
 it('validates billing series and financial year',()=>{expect(billingSchema.safeParse(billing).success).toBe(true);expect(billingSchema.safeParse({...billing,financialYear:'2026-29'}).success).toBe(false);expect(billingSchema.safeParse({...billing,invoicePrefix:'VERY-LONG-PREFIX'}).success).toBe(false);});
 it('validates bank identifiers',()=>{expect(bankSchema.safeParse(bank).success).toBe(true);expect(bankSchema.safeParse({...bank,ifsc:'INVALID'}).success).toBe(false);});
 it('requires LUT details for LUT export treatment',()=>{expect(taxSchema.safeParse(tax).success).toBe(true);expect(taxSchema.safeParse({...tax,exportTaxTreatment:'LUT_WITHOUT_IGST'}).success).toBe(false);});
 it('validates SMTP configuration and test recipient',()=>{expect(emailSchema.safeParse(email).success).toBe(true);expect(recipientSchema.safeParse({recipient:'not-an-email'}).success).toBe(false);});
});
