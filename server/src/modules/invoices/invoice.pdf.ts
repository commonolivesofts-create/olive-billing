import PDFDocument from 'pdfkit';
import {fileURLToPath} from 'node:url';
import {AppError} from '../../utils/app-error.js';
const font=fileURLToPath(new URL('../../../assets/fonts/DejaVuSans.ttf',import.meta.url));
const fail=():never=>{throw new AppError(422,'PDF_GENERATION_FAILED','Unsupported or damaged invoice branding image.');};
export function decodeImage(bytes:Buffer){
 if(!Buffer.isBuffer(bytes)||bytes.length>2*1024*1024)fail();
 try{
  const doc=new PDFDocument({autoFirstPage:false});
  // PDFKit image parser verifies supported PNG/JPEG structure.
  const image=(doc as unknown as {openImage(b:Buffer):{width:number;height:number}}).openImage(bytes);
  if(!image.width||!image.height||image.width*image.height>4000000)fail();
  doc.end();doc.resume();return image;
 }catch{return fail();}
}
type InvoicePDF={
 documentLabel?:string;originalInvoiceNo?:unknown;originalInvoiceDate?:unknown;
 invoiceNo:unknown;invoiceDate:unknown;dueDate:unknown;financialYear:unknown;documentType:unknown;currency:unknown;fxRate:unknown;fxRateDate:unknown;placeOfSupply:unknown;taxTreatment:unknown;poReference:unknown;periodStart:unknown;periodEnd:unknown;notes:unknown;terms:unknown;
 snapshot:Record<string,unknown>|null;lines:Record<string,unknown>[];totals:Record<string,unknown>;irn:Record<string,unknown>|null;
};
export function makeInvoicePdf(invoice:InvoicePDF,logo?:Buffer,signature?:Buffer,qr?:Buffer):Promise<Buffer>{
 return new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:'A4',margin:42,bufferPages:true,info:{Title:(invoice.documentLabel??'Invoice')+' '+String(invoice.invoiceNo),Author:'Olive Billing'}});
  const chunks:Buffer[]=[];doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',()=>reject(new AppError(500,'PDF_GENERATION_FAILED','PDF generation failed.')));
  try{
   const snapshot=invoice.snapshot!;
   const company=snapshot.company as Record<string,unknown>;
   const customer=snapshot.customer as Record<string,unknown>;
   const bank=snapshot.bank as Record<string,unknown>;
   const billing=snapshot.billing as Record<string,unknown>;
   const tax=snapshot.tax as Record<string,unknown>|undefined;
   const val=(v:unknown)=>v==null?'':String(v);
   const line=(label:string,v:unknown)=>{if(v!==null&&v!==undefined&&v!=='')doc.fontSize(9).fillColor('#202a34').text(label+': '+val(v));};
   const heading=(v:string)=>{doc.moveDown(.6).fontSize(12).fillColor('#214769').text(v);doc.moveDown(.25);};
   doc.font(font);
   if(logo){decodeImage(logo);doc.image(logo,42,42,{fit:[105,55]});doc.y=105;}
   doc.fontSize(21).fillColor('#214769').text(val(company.legalName));
   doc.fontSize(9).fillColor('#202a34').text(val(company.billingAddress));
   line('State / PIN',val(company.state)+' '+val(company.pin));line('Country',company.country);line('GSTIN',company.gstin);line('PAN',company.pan);line('CIN',company.cin);line('Email',company.email);line('Phone',company.phone);
   heading(invoice.documentLabel??(invoice.taxTreatment==='NON_GST'?'Invoice':'Tax invoice'));
   line(invoice.documentLabel?'Note number':'Invoice number',invoice.invoiceNo);line('Original invoice number',invoice.originalInvoiceNo);line('Original invoice date',invoice.originalInvoiceDate);line('Financial year',invoice.financialYear);line(invoice.documentLabel?'Note date':'Invoice date',invoice.invoiceDate);line('Due date',invoice.dueDate);line('PO / reference',invoice.poReference);line('Service period',invoice.periodStart?val(invoice.periodStart)+' to '+val(invoice.periodEnd):null);
   heading('Bill to');line('Customer',customer.name);line('Address',customer.billing_address);line('State / postal code',val(customer.state_code)+' '+val(customer.postal_code));line('Country',customer.country_code);line('GSTIN',customer.gstin);line('Place of supply',invoice.placeOfSupply);line('Tax treatment',invoice.taxTreatment);line('Currency',invoice.currency);if(invoice.taxTreatment==='LUT_WITHOUT_IGST'&&tax){line('LUT reference',tax.lutReference);line('LUT validity',val(tax.lutValidFrom)+' to '+val(tax.lutValidTo));}line('FX rate / date',invoice.fxRate?val(invoice.fxRate)+' / '+val(invoice.fxRateDate):null);
   if(invoice.irn){
    heading('E-invoice details');line('IRN',invoice.irn.irn);line('Acknowledgment',invoice.irn.ack_no);line('Acknowledgment date',invoice.irn.ack_at);
    if(!qr)throw new Error('Missing QR');decodeImage(qr);if(doc.y+125>doc.page.height-60)doc.addPage();doc.image(qr,{fit:[115,115]});doc.moveDown();
   }
   heading(invoice.documentLabel?'Affected services':'Services');
   for(const l of invoice.lines){
    if(doc.y>doc.page.height-115)doc.addPage();
    doc.fontSize(10).fillColor('#214769').text(val(l.lineNo)+'. '+val(l.description));
    doc.fontSize(9).fillColor('#202a34').text('SAC: '+(val(l.sacCode)||'—')+(invoice.documentLabel?' | Adjustment quantity: '+val(l.quantity):' | '+val(l.quantity)+' '+val(l.unit)+' × '+val(l.unitRate)+' | Discount: '+val(l.discountAmount)));
    line('Taxable',l.taxableAmount);line('GST rate (%)',l.gstRate);line('CGST / SGST-UTGST / IGST', [l.cgstAmount,l.sgstUtgstAmount,l.igstAmount].map(val).join(' / '));line('Line total',l.lineTotal);doc.moveDown(.5);
   }
   if(doc.y>doc.page.height-220)doc.addPage();
   heading('Totals ('+val(invoice.currency)+')');
   for(const [label,key] of [['Subtotal','subtotal'],['Discount','discountTotal'],['Taxable','taxableTotal'],['CGST','cgstTotal'],['SGST / UTGST','sgstUtgstTotal'],['IGST','igstTotal'],['Round off','roundOff'],['Grand total','grandTotal'],['Total INR','totalInr']])line(label,invoice.totals[key]);
   if(bank){heading('Payment details');for(const [label,key] of [['Bank','bankName'],['Account holder','accountHolder'],['Account number','accountNumber'],['IFSC','ifsc'],['SWIFT','swift'],['Branch','branch'],['UPI','upiId']])line(label,bank[key]);}
   if(invoice.terms||invoice.notes||billing.invoiceFooter){heading('Terms and notes');line('Terms',invoice.terms);line('Notes',invoice.notes);line('Footer',billing.invoiceFooter);}
   if(signature){decodeImage(signature);if(doc.y+90>doc.page.height-60)doc.addPage();doc.image(signature,{fit:[130,70]});doc.moveDown();line('Authorised signature',company.legalName);}
   const pages=doc.bufferedPageRange();for(let i=0;i<pages.count;i++){doc.switchToPage(i);const old=doc.page.margins.bottom;doc.page.margins.bottom=0;doc.fontSize(8).fillColor('#50616e').text(val(invoice.invoiceNo)+'  |  '+(i+1)+' / '+pages.count,42,doc.page.height-28,{width:doc.page.width-84,align:'right',lineBreak:false});doc.page.margins.bottom=old;}
   doc.end();
  }catch(e){doc.destroy();reject(e instanceof AppError?e:new AppError(500,'PDF_GENERATION_FAILED','PDF generation failed.'));}
 });
}
