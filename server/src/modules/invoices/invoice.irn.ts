import {createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {AppError} from '../../utils/app-error.js';
/** Manual IRP import. Verify the signed QR and its invoice binding before release.
 * No portal credential or external service involved. Owner must provision the official
 * public key and confirm the exact payload mapping for the approved IRP.
 */
const reject=():never=>{throw new AppError(422,'VALIDATION_ERROR','IRP signature or invoice binding failed.');};
export function verifySignedQr(token:string,key:string,expected:{irn:string;invoiceNo:string;date:string;seller:string;buyer:string|null;total:string;documentType?:'INV'|'CRN'|'DBN'}){
 try{
  const parts=token.split('.');if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p)))return reject();
  const h=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
  if(h.alg!=='RS256')return reject();
  if(!verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),createPublicKey(key),Buffer.from(parts[2],'base64url')))return reject();
  const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
  const d=typeof payload.data==='string'?JSON.parse(payload.data):payload.data;
  if(!d||typeof d!=='object')return reject();
  const date=expected.date.split('-').reverse().join('/');
  const total=String(d.TotInvVal);
  // Compare decimal amounts without binary floating point arithmetic.
  const decimal=(s:string)=>{if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;const [w,f='']=s.split('.');return BigInt(w)*100n+BigInt(f.padEnd(2,'0'));};
  if(String(d.Irn).toLowerCase()!==expected.irn.toLowerCase()||d.DocNo!==expected.invoiceNo||d.DocTyp!==(expected.documentType??'INV')||d.DocDt!==date||d.SellerGstin!==expected.seller||d.BuyerGstin!==(expected.buyer??'URP')||decimal(total)===null||decimal(total)!==decimal(expected.total))return reject();
 }catch{return reject();}
}
export function verifyConfiguredQr(token:string,expected:Parameters<typeof verifySignedQr>[2]){
 const path=process.env.IRP_QR_PUBLIC_KEY_FILE;
 if(!path)throw new AppError(409,'TAX_CONFIGURATION_REQUIRED','Approved IRP QR public key is not configured.');
 let key:string;try{key=readFileSync(path,'utf8');}catch{throw new AppError(409,'TAX_CONFIGURATION_REQUIRED','Approved IRP QR public key is unavailable.');}
 verifySignedQr(token,key,expected);
}
