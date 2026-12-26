import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../utils/app-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { findAuthUserById } from '../auth/user.repository.js';
import { dashboardSchema, historySchema, exportSchema } from './reports.schemas.js';
import { dashboard, customerHistory, exportHistory } from './reports.repository.js';
import { historyCsv } from './reports.csv.js';

const router = Router();
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError(422, 'VALIDATION_ERROR', 'Validation failed.',
    result.error.issues.map(i=>({field:i.path.join('.'),message:i.message})));
  return result.data;
}
router.use(async (req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  if (!req.session.userId || !(await findAuthUserById(req.session.userId))?.isActive)
    throw new AppError(401,'UNAUTHENTICATED','Authentication required.');
  next();
});
router.get('/dashboard',async(req,res)=>{
  sendSuccess(res,200,'Billing dashboard retrieved.',await dashboard(parse(dashboardSchema,req.query)),res.locals.requestId);
});
router.get('/customer-history',async(req,res)=>{
  sendSuccess(res,200,'Customer billing history retrieved.',await customerHistory(parse(historySchema,req.query)),res.locals.requestId);
});
router.get('/customer-history/export',async(req,res)=>{
  const data=await exportHistory(parse(exportSchema,req.query));
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="customer-billing-history.csv"');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.send(historyCsv(data));
});
export default router;
