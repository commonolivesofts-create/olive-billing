import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../utils/app-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { findAuthUserById } from '../auth/user.repository.js';
import { masterId } from '../masters/masters.schemas.js';
import { businessDate } from './schedule.js';
import { planSchema, planListSchema, chainSchema, projectionSchema, eventSchema, generateSchema, lifecycleSchema, renewSchema } from './billing-plans.schemas.js';
import * as repo from './billing-plans.repository.js';

const router=Router(),csrf=csrfProtection();
function parse<T>(schema:z.ZodType<T>,input:unknown):T {
  const result=schema.safeParse(input);
  if(!result.success)throw new AppError(422,'VALIDATION_ERROR','Validation failed.',result.error.issues.map(i=>({field:i.path.join('.'),message:i.message})));
  return result.data;
}
const id=(req:Request)=>parse(masterId,req.params.id);
const actor=(req:Request,res:Response)=>({userId:req.session.userId!,requestId:String(res.locals.requestId)});
const ok=(res:Response,data:unknown,status=200)=>sendSuccess(res,status,'Billing plan operation completed.',data,res.locals.requestId);
function versioned(res:Response,data:{version:number},status=200) {
  res.setHeader('ETag',`"${data.version}"`);ok(res,data,status);
}
router.use(async(req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(!req.session.userId||!(await findAuthUserById(req.session.userId))?.isActive)throw new AppError(401,'UNAUTHENTICATED','Authentication required.');
  next();
});
router.get('/',async(req,res)=>res.json({success:true,message:'Billing plans retrieved.',...await repo.listPlans(parse(planListSchema,req.query)),requestId:res.locals.requestId}));
// Due/upcoming use the same pagination envelope, with an optional horizon.
router.get('/upcoming',async(req,res)=>{
  const q=parse(planListSchema,req.query);
  const today=businessDate();
  const result=await repo.listPlans({...q,status:'ACTIVE',dueTo:q.dueTo??today});
  res.json({success:true,message:'Upcoming billing retrieved.',...result,requestId:res.locals.requestId});
});
router.post('/',csrf,async(req,res)=>versioned(res,await repo.createPlan(parse(planSchema,req.body),actor(req,res)),201));
router.get('/:id',async(req,res)=>versioned(res,await repo.getPlan(id(req))));
router.put('/:id',csrf,async(req,res)=>versioned(res,await repo.updatePlan(id(req),parse(planSchema,req.body),req.get('If-Match'),actor(req,res))));
router.post('/:id/pause',csrf,async(req,res)=>versioned(res,await repo.changeStatus(id(req),false,parse(lifecycleSchema,req.body),req.get('If-Match'),actor(req,res))));
router.post('/:id/resume',csrf,async(req,res)=>versioned(res,await repo.changeStatus(id(req),true,parse(lifecycleSchema,req.body),req.get('If-Match'),actor(req,res))));
router.post('/:id/renew',csrf,async(req,res)=>versioned(res,await repo.renewPlan(id(req),parse(renewSchema,req.body),req.get('If-Match'),actor(req,res)),201));
router.get('/:id/cycles',async(req,res)=>res.json({success:true,message:'Billing cycles retrieved.',...await repo.listCycles(id(req),parse(chainSchema,req.query)),requestId:res.locals.requestId}));
router.get('/:id/schedule',async(req,res)=>ok(res,await repo.projectSchedule(id(req),parse(projectionSchema,req.query))));
router.get('/:id/events',async(req,res)=>res.json({success:true,message:'Billing plan events retrieved.',...await repo.listEvents(id(req),parse(eventSchema,req.query)),requestId:res.locals.requestId}));
router.post('/:id/generate',csrf,async(req,res)=>{
  const result=await repo.generateCycle(id(req),parse(generateSchema,req.body),req.get('If-Match'),actor(req,res));
  if(result.kind!=='success')throw new AppError(409,'INVALID_STATUS','Billing period requires review.');
  ok(res,result.data,result.created?201:200);
});
export default router;
