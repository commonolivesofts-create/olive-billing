/** Fixed-point quantities/rates (6 decimal digits) and per-line money (2 digits). */
export const SCALE=1000000n;
export function micros(value:string):bigint {
 if(!/^\d{1,14}(?:\.\d{1,6})?$/.test(value))throw new RangeError('Invalid decimal');
 const [w,f='']=value.split('.');return BigInt(w)*SCALE+BigInt(f.padEnd(6,'0'));
}
const round=(n:bigint,d:bigint)=>(n+d/2n)/d;
export const money=(n:bigint)=>`${n/100n}.${String(n%100n).padStart(2,'0')}`;
type Line={quantity:string;unitRate:string;discountAmount:string;gstRate:string};
export type TaxMode='NONE'|'SPLIT'|'IGST';
export function calculate(lines:readonly Line[],mode:TaxMode,fxRate:string|null){
 let sub=0n,discount=0n,taxable=0n,cgst=0n,sgst=0n,igst=0n;
 const result=lines.map(l=>{
  const qty=micros(l.quantity),rate=micros(l.unitRate),disc=micros(l.discountAmount),gst=micros(l.gstRate);
  if(qty===0n||gst>100n*SCALE||qty*rate<disc*SCALE)throw new RangeError('Invalid quantity, discount or tax rate');
  const gross=round(qty*rate,10000000000n), net=round(qty*rate-disc*SCALE,10000000000n);
  const tax=mode==='NONE'?0n:round(net*gst,100n*SCALE);
  const c=mode==='SPLIT'?round(tax,2n):0n,s=mode==='SPLIT'?tax-c:0n,i=mode==='IGST'?tax:0n;
  sub+=gross;discount+=gross-net;taxable+=net;cgst+=c;sgst+=s;igst+=i;
  return {subtotal:money(gross),discountAmount:money(gross-net),taxableAmount:money(net),gstRate:l.gstRate,cgstAmount:money(c),sgstUtgstAmount:money(s),igstAmount:money(i),lineTotal:money(net+tax)};
 });
 const total=taxable+cgst+sgst+igst;
 const converted=fxRate?round(total*micros(fxRate),SCALE):total;
 if(total>9999999999999999n||converted>9999999999999999n||sub>9999999999999999n)throw new RangeError('Invoice exceeds supported amount');
 return {lines:result,subtotal:money(sub),discountTotal:money(discount),taxableTotal:money(taxable),cgstTotal:money(cgst),sgstUtgstTotal:money(sgst),igstTotal:money(igst),roundOff:'0.00',grandTotal:money(total),totalInr:money(converted)};
}
