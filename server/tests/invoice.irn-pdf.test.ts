import {generateKeyPairSync,sign} from 'node:crypto';
import {describe,it,expect} from 'vitest';
import {verifySignedQr} from '../src/modules/invoices/invoice.irn.js';
import {makeInvoicePdf} from '../src/modules/invoices/invoice.pdf.js';
import QRCode from 'qrcode';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key=publicKey.export({type:'spki',format:'pem'}).toString();
const expected={irn:'a'.repeat(64),invoiceNo:'I/2026-27/001',date:'2026-12-23',seller:'27ABCDE1234F1Z5',buyer:null,total:'118.00'};
const encode=(o:unknown)=>Buffer.from(JSON.stringify(o)).toString('base64url');
const claims={Irn:expected.irn,DocNo:expected.invoiceNo,DocDt:'23/12/2026',DocTyp:'INV',SellerGstin:expected.seller,BuyerGstin:'URP',TotInvVal:118};
function token(data:unknown,algorithm='RS256'){const s=encode({alg:algorithm})+'.'+encode({data:JSON.stringify(data)});return s+'.'+sign('RSA-SHA256',Buffer.from(s),privateKey).toString('base64url');}
describe('IRP and PDF',()=>{
 it('validates signed QR bound to expected invoice',()=>expect(()=>verifySignedQr(token(claims),key,expected)).not.toThrow());
 it('rejects different invoice number',()=>expect(()=>verifySignedQr(token({...claims,DocNo:'OTHER'}),key,expected)).toThrow());
 it('rejects different amount',()=>expect(()=>verifySignedQr(token({...claims,TotInvVal:117}),key,expected)).toThrow());
 it('rejects nonsigned or unexpected algorithm',()=>{expect(()=>verifySignedQr('hello',key,expected)).toThrow();expect(()=>verifySignedQr(token(claims,'none'),key,expected)).toThrow();});
 it('generates valid multi-page PDF with long lines and QR',async()=>{
  const qr=await QRCode.toBuffer(token(claims));
  const doc=await makeInvoicePdf({invoiceNo:expected.invoiceNo,invoiceDate:expected.date,dueDate:'2027-01-23',financialYear:'2026-27',documentType:'ONE_TIME',currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:'Maharashtra',taxTreatment:'DOMESTIC',poReference:null,periodStart:null,periodEnd:null,notes:'Notes',terms:'Due in 30 days',snapshot:{company:{legalName:'Olive TEST',billingAddress:'Pune',gstin:expected.seller},customer:{name:'TEST Customer'},bank:{bankName:'TEST Bank',accountNumber:'000000123'},billing:{}},lines:Array.from({length:30},(_,i)=>({lineNo:i+1,description:'Long service description '.repeat(60),quantity:'1',unitRate:'100',discountAmount:'0',taxableAmount:'100.00',gstRate:'18',cgstAmount:'9.00',sgstUtgstAmount:'9.00',igstAmount:'0.00',lineTotal:'118.00'})),totals:{grandTotal:'3540.00'},irn:{irn:expected.irn,ack_no:'123',ack_at:expected.date}},undefined,undefined,qr);
  expect(doc.subarray(0,5).toString()).toBe('%PDF-');expect(doc.toString('latin1')).toContain('%%EOF');expect((doc.toString('latin1').match(/\/Type \/Page\b/g)||[]).length).toBeGreaterThan(1);
 });
});
