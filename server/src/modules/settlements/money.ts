import {AppError} from '../../utils/app-error.js';
import {micros,SCALE} from '../invoices/calculation.js';
export const cents=(v:unknown):bigint=>{
 const s=String(v);if(!/^-?\d{1,18}(?:\.\d{1,2})?$/.test(s))throw new Error('Invalid stored money');
 const [w,f='']=s.replace(/^-/,'').split('.');return (s.startsWith('-')?-1n:1n)*(BigInt(w)*100n+BigInt(f.padEnd(2,'0')));
};
export const money=(n:bigint)=> (n<0n?'-':'')+(n<0n?-n:n)/100n+'.'+String((n<0n?-n:n)%100n).padStart(2,'0');
export const round=(n:bigint,d:bigint)=>(n+d/2n)/d;
export const invalid=(m:string):never=>{throw new AppError(422,'VALIDATION_ERROR',m);};
export const conflict=(m:string):never=>{throw new AppError(409,'INVALID_STATUS',m);};
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function settlement(total:string,credit:string,debit:string,received:string,tds:string,status:string,dueDate:string){
 const balance=cents(total)+cents(debit)-cents(credit)-cents(received)-cents(tds);
 return {creditTotal:money(cents(credit)),debitTotal:money(cents(debit)),receivedTotal:money(cents(received)),tdsTotal:money(cents(tds)),balance:status==='ISSUED'?money(balance):null,paymentStatus:status!=='ISSUED'?'NOT_APPLICABLE':balance===0n?'PAID':cents(received)+cents(tds)>0n?'PARTIAL':'UNPAID',overdue:status==='ISSUED'&&balance>0n&&dueDate<today()};
}
export function validateReceipt(v:{receivedAmount:string;tdsAmount:string;receivedInr:string|null;reference:string|null},currency:string,balance:bigint){
 const amount=cents(v.receivedAmount),tds=cents(v.tdsAmount);
 if(amount+tds<=0n)invalid('Positive receipt or TDS required.');
 if(amount+tds>balance)conflict('Receipt exceeds outstanding balance.');
 if(tds>0n&&(!v.reference||currency!=='INR'))invalid('INR TDS requires evidence reference; foreign TDS policy pending approval.');
 if(currency==='INR'&&v.receivedInr!==null)invalid('INR receipt must omit actual INR conversion.');
 if(currency!=='INR'&&(v.receivedInr===null||cents(v.receivedInr)<=0n))invalid('Actual INR received required for foreign receipt.');
}
export function adjustmentLine(source:{quantity:string;taxable_amount:string;cgst_amount:string;sgst_utgst_amount:string;igst_amount:string;gst_rate:string},input:{quantity:string|null;taxableAmount:string|null;adjustTax:boolean}){
 const original=cents(source.taxable_amount);if(original<=0n)invalid('Original taxable value must be positive.');
 const taxable=input.quantity!==null?round(original*micros(input.quantity),micros(source.quantity)):cents(input.taxableAmount);
 if(taxable<=0n||taxable>9999999999999999n)invalid('Adjustment amount outside supported range.');
 const tax=(s:string)=>input.adjustTax?round(cents(s)*taxable,original):0n;
 const c=tax(source.cgst_amount),s=tax(source.sgst_utgst_amount),i=tax(source.igst_amount);
 return {taxableAmount:money(taxable),cgstAmount:money(c),sgstUtgstAmount:money(s),igstAmount:money(i),lineTotal:money(taxable+c+s+i)};
}
export const inr=(total:bigint,rate:string|null)=>money(rate?round(total*micros(rate),SCALE):total);
