import { z } from 'zod';
import { masterId } from '../masters/masters.schemas.js';

const date = z.iso.date().refine(v => v >= '1000-01-01' && v <= '9998-12-31');
const common = {
  customerId: masterId.optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  dateFrom: date.optional(),
  dateTo: date.optional(),
};
const paging = {
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};
const history = {
  ...common,
  financialYear: z.string().regex(/^\d{4}-\d{2}$/)
    .refine(v => Number(v.slice(0,4)) >= 1000 && v.slice(5) === String(Number(v.slice(0,4)) + 1).slice(-2))
    .optional(),
  periodFrom: date.optional(),
  periodTo: date.optional(),
  status: z.enum(['DRAFT', 'PENDING_IRN', 'ISSUED', 'CANCELLED']).optional(),
  paymentStatus: z.enum(['UNPAID', 'PARTIAL', 'PAID', 'NOT_APPLICABLE']).optional(),
};
function ordered(v: { dateFrom?: string; dateTo?: string; periodFrom?: string; periodTo?: string }, ctx: z.RefinementCtx) {
  if (v.dateFrom && v.dateTo && v.dateFrom > v.dateTo)
    ctx.addIssue({ code: 'custom', path: ['dateTo'], message: 'End date precedes start date.' });
  if (v.periodFrom && v.periodTo && v.periodFrom > v.periodTo)
    ctx.addIssue({ code: 'custom', path: ['periodTo'], message: 'End period precedes start period.' });
}
export const dashboardSchema = z.strictObject({ ...common, ...paging }).superRefine(ordered);
export const historySchema = z.strictObject({ ...history, ...paging }).superRefine(ordered);
export const exportSchema = z.strictObject(history).superRefine(ordered);
export type DashboardQuery = z.infer<typeof dashboardSchema>;
export type HistoryQuery = z.infer<typeof historySchema>;
export type HistoryFilters = z.infer<typeof exportSchema>;
