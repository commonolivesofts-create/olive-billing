import {describe,it,expect} from 'vitest';
import {settlement,validateReceipt,cents,adjustmentLine,inr,money} from '../src/modules/settlements/money.js';
import {receiptSchema,noteSchema} from '../src/modules/settlements/settlement.schemas.js';
const receipt={receivedAmount:'90.00',tdsAmount:'10.00',receivedInr:null,reference:'TEST TDS evidence'};
const line={quantity:'2.000000',taxable_amount:'100.00',gst_rate:'18.000000',cgst_amount:'9.00',sgst_utgst_amount:'9.00',igst_amount:'0.00'};
describe('Settlement fixed point and guards',()=>{
 it('calculates partial balance with credit, debit and TDS',()=>expect(settlement('100','10','20','30','5','ISSUED','2000-01-01')).toMatchObject({balance:'75.00',paymentStatus:'PARTIAL',overdue:true}));
 it('supports full credit settlement without cash',()=>expect(settlement('100','100','0','0','0','ISSUED','2000-01-01')).toMatchObject({balance:'0.00',paymentStatus:'PAID',overdue:false}));
 it('does not expose a payable draft',()=>expect(settlement('100','0','0','0','0','DRAFT','2000-01-01').balance).toBeNull());
 it('accepts receipt and evidenced INR TDS',()=>expect(()=>validateReceipt(receipt,'INR',10000n)).not.toThrow());
 it('rejects excess settlement',()=>expect(()=>validateReceipt(receipt,'INR',9999n)).toThrow());
 it('rejects foreign TDS and missing evidence',()=>{expect(()=>validateReceipt({...receipt,reference:null},'INR',10000n)).toThrow();expect(()=>validateReceipt({...receipt,receivedInr:'100'},'USD',10000n)).toThrow();});
 it('requires actual INR for foreign cash',()=>{expect(()=>validateReceipt({...receipt,tdsAmount:'0'},'USD',10000n)).toThrow();expect(()=>validateReceipt({...receipt,tdsAmount:'0',receivedInr:'7500'},'USD',10000n)).not.toThrow();});
 it('computes correction using immutable original amounts',()=>expect(adjustmentLine(line,{quantity:'1',taxableAmount:null,adjustTax:true})).toEqual({taxableAmount:'50.00',cgstAmount:'4.50',sgstUtgstAmount:'4.50',igstAmount:'0.00',lineTotal:'59.00'}));
 it('permits value-only adjustment without tax',()=>expect(adjustmentLine(line,{quantity:null,taxableAmount:'20.01',adjustTax:false}).lineTotal).toBe('20.01'));
 it('uses original historical FX rate and exact cents',()=>{expect(inr(123n,'82.500000')).toBe('101.48');expect(money(cents('-0.01'))).toBe('-0.01');});
 it('rejects duplicate or ambiguous adjustment line inputs',()=>{const l={invoiceLineId:'1',quantity:'1',taxableAmount:null,adjustTax:true};const v={type:'CREDIT',noteDate:'2026-12-23',reason:'TEST',lines:[l]};expect(noteSchema.safeParse(v).success).toBe(true);expect(noteSchema.safeParse({...v,lines:[l,l]}).success).toBe(false);expect(noteSchema.safeParse({...v,lines:[{...l,taxableAmount:'1'}]}).success).toBe(false);});
 it('rejects negative or excess precision receipt',()=>{const r={...receipt,requestKey:crypto.randomUUID(),receiptDate:'2026-12-23',paymentMode:'UPI',notes:null};expect(receiptSchema.safeParse(r).success).toBe(true);expect(receiptSchema.safeParse({...r,receivedAmount:'1.001'}).success).toBe(false);expect(receiptSchema.safeParse({...r,receivedAmount:'-1'}).success).toBe(false);});
});
