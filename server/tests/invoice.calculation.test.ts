import {describe,it,expect} from 'vitest';
import {calculate} from '../src/modules/invoices/calculation.js';
import {draftSchema,financialYear} from '../src/modules/invoices/invoice.schemas.js';
const line={quantity:'2.5',unitRate:'100.00',discountAmount:'10',gstRate:'18'};
const draft={customerId:'1',documentType:'ONE_TIME',invoiceDate:'2026-12-23',dueDate:'2027-01-23',poReference:null,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:null,taxTreatment:'NON_GST',bankAccountId:null,notes:null,terms:null,lines:[]};
describe('Invoice financial rules',()=>{
 it('calculates domestic split',()=>expect(calculate([line],'SPLIT',null)).toMatchObject({subtotal:'250.00',discountTotal:'10.00',taxableTotal:'240.00',cgstTotal:'21.60',sgstUtgstTotal:'21.60',igstTotal:'0.00',grandTotal:'283.20',totalInr:'283.20'}));
 it('calculates IGST',()=>expect(calculate([line],'IGST',null)).toMatchObject({cgstTotal:'0.00',igstTotal:'43.20',grandTotal:'283.20'}));
 it('calculates LUT/non-GST and FX',()=>expect(calculate([line],'NONE','83.125')).toMatchObject({grandTotal:'240.00',totalInr:'19950.00'}));
 it('uses half-up and deterministic split without losing a paisa',()=>expect(calculate([{quantity:'1',unitRate:'0.055',discountAmount:'0',gstRate:'18'}],'SPLIT',null)).toMatchObject({subtotal:'0.06',cgstTotal:'0.01',sgstUtgstTotal:'0.00',grandTotal:'0.07'}));
 it('rejects excessive discount',()=>expect(()=>calculate([{...line,discountAmount:'250.01'}],'NONE',null)).toThrow());
 it('rejects zero quantity',()=>expect(()=>calculate([{...line,quantity:'0'}],'NONE',null)).toThrow());
 it('rejects invalid tax percentage',()=>expect(()=>calculate([{...line,gstRate:'101'}],'IGST',null)).toThrow());
 it('derives April-March FY',()=>{expect(financialYear('2027-03-31')).toBe('2026-27');expect(financialYear('2027-04-01')).toBe('2027-28');});
 it('rejects client totals and invalid date ranges',()=>{expect(draftSchema.safeParse({...draft,totals:{}}).success).toBe(false);expect(draftSchema.safeParse({...draft,dueDate:'2026-01-01'}).success).toBe(false);});
 it('requires dated FX for foreign currency',()=>{expect(draftSchema.safeParse({...draft,currency:'USD'}).success).toBe(false);expect(draftSchema.safeParse({...draft,currency:'USD',fxRate:'83.1',fxRateDate:'2026-12-22'}).success).toBe(true);});
 it('requires both billing-period dates',()=>expect(draftSchema.safeParse({...draft,documentType:'BILLING_PERIOD'}).success).toBe(false));
});
