import express, {Router} from 'express';
import type {Request,RequestHandler} from 'express';
import {timingSafeEqual,createCipheriv,createDecipheriv,randomBytes,hkdfSync} from 'node:crypto';
import {z} from 'zod';
import {ERROR_CODES} from '../../constants/error-codes.js';
import {AppError} from '../../utils/app-error.js';
import {sendSuccess} from '../../utils/api-response.js';
import {findAuthUserById} from '../auth/user.repository.js';
import {withTransaction} from '../../database/transaction.js';
import {pool} from '../../database/pool.js';
import {companySchema,billingSchema,bankSchema,taxSchema,emailSchema,recipientSchema} from './settings.schemas.js';
import {readSingleton,writeSingleton,readBanks,bankWrite,setDefaultBank,deleteBank,writeEmail,parseJson,saveAsset,readAsset,verifyAssets} from './settings.repository.js';
import {sendTestEmail} from './settings.smtp.js';
import {issuedSeriesConflicts} from './settings.billing.js';
const router=Router();
const idPattern=/^[1-9][0-9]{0,19}$/;
const fail=(status:number,code:typeof ERROR_CODES[keyof typeof ERROR_CODES],msg:string):never=>{throw new AppError(status,code,msg)};
const reqId=(req:Request)=>req.res?.locals.requestId as string;
const success=(req:Request,res:Parameters<typeof sendSuccess>[0],msg:string,data:unknown,status=200)=>sendSuccess(res,status,msg,data,reqId(req));
const auth:RequestHandler=async(req,_res,next)=>{try{const id=req.session.userId;if(!id||!(await findAuthUserById(id))?.isActive)fail(401,ERROR_CODES.UNAUTHENTICATED,'Authentication required');next();}catch(e){next(e)}};
const csrf:RequestHandler=(req,_res,next)=>{try{const a=req.session.csrfToken;const b=req.get('X-CSRF-Token');if(!a||!b||Buffer.byteLength(a)!==Buffer.byteLength(b)||!timingSafeEqual(Buffer.from(a),Buffer.from(b)))fail(403,ERROR_CODES.CSRF_INVALID,'Invalid CSRF token');next();}catch(e){next(e)}};
const validate=<T>(schema:z.ZodType<T>,body:unknown):T=>{const r=schema.safeParse(body);if(!r.success)throw new AppError(422,ERROR_CODES.VALIDATION_ERROR,'Validation failed',r.error.issues.map(i=>({field:i.path.join('.'),message:i.message})));return r.data};
const guarded=(fn:RequestHandler):RequestHandler=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
router.use(auth);
router.get('/company',guarded(async(req,res)=>{const r=await readSingleton('company_settings');success(req,res,'Company settings retrieved',{company:r?parseJson(r.payload):null});}));
router.put('/company',csrf,guarded(async(req,res)=>{const v=validate(companySchema,req.body);await withTransaction(async conn=>{
 if(!await verifyAssets(conn,v.logoAssetId,v.signatureAssetId))fail(422,ERROR_CODES.VALIDATION_ERROR,'Unknown company asset');
 await conn.execute('INSERT INTO company_settings (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[JSON.stringify(v)]);
 });success(req,res,'Company settings saved',{company:v});}));
router.get('/billing',guarded(async(req,res)=>{const r=await readSingleton('billing_settings');success(req,res,'Billing settings retrieved',{billing:r?parseJson(r.payload):null});}));
router.put('/billing',csrf,guarded(async(req,res)=>{const v=validate(billingSchema,req.body);await withTransaction(async conn=>{
 const [settingsRows]=await conn.execute<import('mysql2/promise').RowDataPacket[]>('SELECT payload FROM billing_settings WHERE id=1 FOR UPDATE');
 const previous=settingsRows[0]?parseJson(settingsRows[0].payload):null;
 const [rows]=await conn.execute<import('mysql2/promise').RowDataPacket[]>('SELECT document_type,financial_year,prefix,last_issued_number FROM document_sequences WHERE financial_year=? FOR UPDATE',[v.financialYear]);
 if(issuedSeriesConflicts(v,previous,rows.map(row=>({document_type:row.document_type,prefix:row.prefix,last_issued_number:row.last_issued_number}))))fail(409,ERROR_CODES.DUPLICATE_RECORD,'Cannot change an issued document series');
 await conn.execute('INSERT INTO billing_settings (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[JSON.stringify(v)]);
 });success(req,res,'Billing settings saved',{billing:v});}));
router.get('/banks',guarded(async(req,res)=>success(req,res,'Bank accounts retrieved',{banks:await readBanks()})));
router.post('/banks',csrf,guarded(async(req,res)=>{const v=validate(bankSchema,req.body);const b=await bankWrite(v);success(req,res,'Bank account created',{bank:b},201);}));
const paramId=(req:Request)=>{const id=String(req.params.id);if(!idPattern.test(id))fail(422,ERROR_CODES.VALIDATION_ERROR,'Invalid bank ID');return id};
router.put('/banks/:id',csrf,guarded(async(req,res)=>{const b=await bankWrite(validate(bankSchema,req.body),paramId(req));if(!b)fail(404,ERROR_CODES.NOT_FOUND,'Bank account not found');success(req,res,'Bank account updated',{bank:b});}));
router.put('/banks/:id/default',csrf,guarded(async(req,res)=>{const updated=await setDefaultBank(paramId(req));if(!updated)fail(404,ERROR_CODES.NOT_FOUND,'Bank account not found');success(req,res,'Default bank updated',{bank:updated});}));
router.delete('/banks/:id',csrf,guarded(async(req,res)=>{if(!await deleteBank(paramId(req)))fail(404,ERROR_CODES.NOT_FOUND,'Bank account not found');success(req,res,'Bank account deleted',{});}));
router.get('/tax',guarded(async(req,res)=>{const r=await readSingleton('tax_settings');success(req,res,'Tax settings retrieved',{tax:r?parseJson(r.payload):null});}));
router.put('/tax',csrf,guarded(async(req,res)=>{const v=validate(taxSchema,req.body);await writeSingleton('tax_settings',v);success(req,res,'Tax settings saved',{tax:v});}));
const secretKey=()=>{const s=process.env.SESSION_SECRET;if(!s||s.length<32)throw new Error('Missing session secret');return Buffer.from(hkdfSync('sha256',s,'olive-billing-p03','smtp-credential-v1',32));};
const encrypt=(plain:string)=>{const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',secretKey(),iv);const ct=Buffer.concat([cipher.update(plain,'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),ct].map(b=>b.toString('base64')).join(':');};
const decrypt=(encoded:string)=>{const [a,b,c]=encoded.split(':');if(!a||!b||!c)throw new Error('Invalid encrypted SMTP credential');const dec=createDecipheriv('aes-256-gcm',secretKey(),Buffer.from(a,'base64'));dec.setAuthTag(Buffer.from(b,'base64'));return Buffer.concat([dec.update(Buffer.from(c,'base64')),dec.final()]).toString('utf8');};
router.get('/email',guarded(async(req,res)=>{const r=await readSingleton('email_settings');success(req,res,'Email settings retrieved',{email:r?{...parseJson(r.payload),hasPassword:!!r.encrypted_password}:null});}));
router.put('/email',csrf,guarded(async(req,res)=>{const v=validate(emailSchema,req.body);const {password,...publicData}=v;await writeEmail(publicData,password?encrypt(password):null,password!==undefined);const r=await readSingleton('email_settings');success(req,res,'Email settings saved',{email:{...publicData,hasPassword:!!r?.encrypted_password}});}));
let lastTest=0;
router.post('/email/test',csrf,guarded(async(req,res)=>{
 const {recipient}=validate(recipientSchema,req.body);const r=await readSingleton('email_settings');if(!r?.encrypted_password)throw new AppError(422,ERROR_CODES.VALIDATION_ERROR,'SMTP settings and password required');
 if(Date.now()-lastTest<15000)fail(429,ERROR_CODES.RATE_LIMIT_EXCEEDED,'Please wait before testing again');lastTest=Date.now();
 try{await sendTestEmail({...parseJson(r.payload),password:decrypt(r.encrypted_password)} as Parameters<typeof sendTestEmail>[0],recipient);}catch{fail(503,ERROR_CODES.SERVICE_UNAVAILABLE,'SMTP test failed');}
 success(req,res,'Test email accepted by SMTP server',{sent:true});
}));
const imageBytes=express.raw({type:'multipart/form-data',limit:'3mb'});
function multipartImage(req:Request):{mime:string;bytes:Buffer}{
 const type=req.get('content-type')??'';const m=/boundary=(?:"([^"]+)"|([^;]+))/.exec(type);if(!m)throw new AppError(422,ERROR_CODES.VALIDATION_ERROR,'Multipart boundary required');
 const raw=req.body;if(!Buffer.isBuffer(raw))fail(422,ERROR_CODES.VALIDATION_ERROR,'Multipart body required');
 const boundary=Buffer.from('--'+(m[1]??m[2]));const start=raw.indexOf(boundary);if(start!==0)fail(422,ERROR_CODES.VALIDATION_ERROR,'Invalid multipart body');
 const headerEnd=raw.indexOf(Buffer.from('\r\n\r\n'),boundary.length);if(headerEnd<0||headerEnd>2048)fail(422,ERROR_CODES.VALIDATION_ERROR,'Invalid multipart headers');
 const headers=raw.subarray(boundary.length,headerEnd).toString('latin1');if(!/name="file"/.test(headers))fail(422,ERROR_CODES.VALIDATION_ERROR,'File field required');
 const end=raw.indexOf(Buffer.concat([Buffer.from('\r\n'),boundary]),headerEnd+4);if(end<0)fail(422,ERROR_CODES.VALIDATION_ERROR,'Invalid multipart termination');
 const bytes=raw.subarray(headerEnd+4,end);if(bytes.length===0||bytes.length>2*1024*1024)fail(422,ERROR_CODES.VALIDATION_ERROR,'Image must be 2 MiB or smaller');
 const png=bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpeg=bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217;
 if(!png&&!jpeg)fail(422,ERROR_CODES.VALIDATION_ERROR,'Only PNG or JPEG images allowed');
 const trailing=raw.subarray(end+2+boundary.length).toString('latin1');if(!trailing.startsWith('--'))fail(422,ERROR_CODES.VALIDATION_ERROR,'Only one file allowed');
 return {mime:png?'image/png':'image/jpeg',bytes};
}
for(const kind of ['logo','signature'] as const){router.post('/company/'+kind,csrf,imageBytes,guarded(async(req,res)=>{const {mime,bytes}=multipartImage(req);const id=await saveAsset(kind,mime,bytes);success(req,res,'Company asset uploaded',{asset:{id,url:'/api/v1/settings/assets/'+id}});}));}
router.get('/assets/:id',guarded(async(req,res)=>{const id=paramId(req);const asset=await readAsset(id);if(!asset)fail(404,ERROR_CODES.NOT_FOUND,'Asset not found');res.setHeader('Content-Type',asset.mime_type);res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.send(asset.bytes);}));
export default router;
