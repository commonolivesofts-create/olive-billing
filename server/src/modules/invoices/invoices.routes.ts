import {Router,type Request,type Response} from 'express';
import {z} from 'zod';
import {AppError} from '../../utils/app-error.js';
import {sendSuccess} from '../../utils/api-response.js';
import {csrfProtection} from '../../middleware/csrf.js';
import {findAuthUserById} from '../auth/user.repository.js';
import {masterId} from '../masters/masters.schemas.js';
import {draftSchema,listSchema,cancelSchema,irnSchema,emailInvoiceSchema} from './invoice.schemas.js';
import * as repo from './invoices.repository.js';
import {duplicateSchema} from '../billing-plans/billing-plans.schemas.js';
import {deliverInvoice,emailHistory,reconcileEmail} from './invoice.email.js';
import settlementsRouter from '../settlements/settlements.routes.js';
const router=Router(),csrf=csrfProtection();
function parse<T>(schema:z.ZodType<T>,input:unknown):T{
 const r=schema.safeParse(input);if(!r.success)throw new AppError(422,'VALIDATION_ERROR','Validation failed.',r.error.issues.map(i=>({field:i.path.join('.'),message:i.message})));return r.data;
}
const id=(req:Request)=>parse(masterId,req.params.id);
const actor=(req:Request,res:Response)=>({userId:req.session.userId!,requestId:String(res.locals.requestId)});
const ok=(res:Response,data:unknown,status=200)=>sendSuccess(res,status,'Invoice operation completed.',data,res.locals.requestId);
const versioned=(res:Response,data:{version:number},status=200)=>{res.setHeader('ETag',`"${data.version}"`);ok(res,data,status);};
router.use(async(req,res,next)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!req.session.userId||!(await findAuthUserById(req.session.userId))?.isActive)throw new AppError(401,'UNAUTHENTICATED','Authentication required.');
 next();
});
router.use(settlementsRouter);
router.get('/',async(req,res)=>res.json({success:true,message:'Invoices retrieved.',...await repo.listInvoices(parse(listSchema,req.query)),requestId:res.locals.requestId}));
router.post('/preview',csrf,async(req,res)=>ok(res,await repo.preview(parse(draftSchema,req.body))));
router.post('/',csrf,async(req,res)=>versioned(res,await repo.saveDraft(parse(draftSchema,req.body),null,undefined,actor(req,res)),201));
router.get('/:id',async(req,res)=>versioned(res,await repo.getInvoice(id(req))));
router.put('/:id',csrf,async(req,res)=>versioned(res,await repo.saveDraft(parse(draftSchema,req.body),id(req),req.get('If-Match'),actor(req,res))));
router.post('/:id/duplicate',csrf,async(req,res)=>versioned(res,await repo.duplicateInvoice(id(req),parse(duplicateSchema,req.body),actor(req,res)),201));
router.post('/:id/issue',csrf,async(req,res)=>{parse(z.strictObject({}),req.body);versioned(res,await repo.issueInvoice(id(req),req.get('If-Match'),actor(req,res)));});
router.post('/:id/irn',csrf,async(req,res)=>versioned(res,await repo.attachIrn(id(req),parse(irnSchema,req.body),req.get('If-Match'),actor(req,res))));
router.post('/:id/cancel',csrf,async(req,res)=>versioned(res,await repo.cancelInvoice(id(req),parse(cancelSchema,req.body),req.get('If-Match'),actor(req,res))));
router.post('/:id/pdf',csrf,async(req,res)=>{parse(z.strictObject({}),req.body);const doc=await repo.generateDocument(id(req));ok(res,{id:doc.id,sha256:doc.hash,url:'/api/v1/invoices/'+id(req)+'/pdf'});});
router.get('/:id/pdf',async(req,res)=>{const bytes=await repo.getDocument(id(req));res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',(req.query.download==='1'?'attachment':'inline')+'; filename="invoice-'+id(req)+'.pdf"');res.setHeader('X-Content-Type-Options','nosniff');res.send(bytes);});
router.get('/:id/emails',async(req,res)=>ok(res,await emailHistory(id(req))));
router.post('/:id/emails',csrf,async(req,res)=>ok(res,await deliverInvoice(id(req),parse(emailInvoiceSchema,req.body),actor(req,res))));
router.post('/:id/emails/:key/reconcile',csrf,async(req,res)=>{
 const input=parse(z.strictObject({status:z.enum(['SENT','FAILED']),reason:z.string().trim().min(10).max(200)}),req.body);
 ok(res,await reconcileEmail(id(req),parse(z.uuid(),req.params.key),input,actor(req,res)));
});
export default router;
