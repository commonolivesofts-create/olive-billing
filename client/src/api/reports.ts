import { z } from "zod";
import { apiGet } from "./client";
import { ApiError } from "./errors";
import { apiPaginationSchema } from "./schemas";
import { masterIdSchema } from "./masters.schemas";
import { INVOICE_STATUSES, INVOICE_PAYMENT_STATUSES, INVOICE_DOCUMENT_TYPES } from "./invoices.schemas";
import { getSessionGeneration, notifySessionFailure } from "./sessionEvents";
import { env } from "../config/env";

const date = z.iso.date();
const money = z.string().regex(/^-?\d+\.\d{2}$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
const count = z.number().int().nonnegative();
const fy = z.string().regex(/^\d{4}-\d{2}$/).refine(v => (Number(v.slice(0,4))+1)%100 === Number(v.slice(5)));
const common = { customerId: masterIdSchema.optional(), currency: currency.optional(), dateFrom: date.optional(), dateTo: date.optional() };
const history = { ...common, financialYear: fy.optional(), periodFrom: date.optional(), periodTo: date.optional(), status: z.enum(INVOICE_STATUSES).optional(), paymentStatus: z.enum(INVOICE_PAYMENT_STATUSES).optional() };
const paging = { page: z.number().int().min(1).max(1000000).optional(), limit: z.number().int().min(1).max(100).optional() };
const ordered = (v: {dateFrom?: string; dateTo?: string; periodFrom?: string; periodTo?: string}) => (!v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo) && (!v.periodFrom || !v.periodTo || v.periodFrom <= v.periodTo);
export const dashboardFiltersSchema = z.strictObject(common).refine(ordered, "Invalid date range");
export const historyFiltersSchema = z.strictObject(history).refine(ordered, "Invalid date range");
const dashboardQuery = z.strictObject({...common,...paging}).refine(ordered);
const historyQuery = z.strictObject({...history,...paging}).refine(ordered);
export type DashboardFilters = z.infer<typeof dashboardFiltersSchema>;
export type HistoryFilters = z.infer<typeof historyFiltersSchema>;
export const reportInvoiceSchema = z.object({
 id: masterIdSchema, customerId: masterIdSchema, customerName: z.string(), invoiceNo: z.string().nullable(), documentType: z.enum(INVOICE_DOCUMENT_TYPES), financialYear: fy, invoiceDate: date, dueDate: date, periodStart: date.nullable(), periodEnd: date.nullable(), currency, status: z.enum(INVOICE_STATUSES), grandTotal: money,
 billingPlanId: masterIdSchema.nullable(), billingPlanName: z.string().nullable(), predecessorPlanId: masterIdSchema.nullable(), sourceInvoiceId: masterIdSchema.nullable(), previousInvoiceReference: z.string().nullable(), billingCycleId: masterIdSchema.nullable(), scheduledDate: date.nullable(), creditTotal: money, debitTotal: money, receivedTotal: money, tdsTotal: money, balance: money.nullable(), paymentStatus: z.enum(INVOICE_PAYMENT_STATUSES), overdue: z.boolean(),
});
export const reportPlanSchema = z.object({id: masterIdSchema, customerId: masterIdSchema, customerName: z.string(), name: z.string(), status: z.string(), currency, startDate: date, endDate: date.nullable(), nextPeriodStart: date.nullable(), nextBillDate: date.nullable(), predecessorPlanId: masterIdSchema.nullable()});
export const currencySummarySchema = z.object({currency, invoiceCount: count, draftCount: count, dueDraftCount: count, issuedCount: count, unpaidCount: count, overdueCount: count, paidCount: count, issuedTotal: money, debitTotal: money, creditTotal: money, receivedTotal: money, tdsTotal: money, outstandingTotal: money, overdueTotal: money});
const invoicePage = z.object({items: reportInvoiceSchema.array(), pagination: apiPaginationSchema});
const planPage = z.object({items: reportPlanSchema.array(), pagination: apiPaginationSchema});
const summary = {asOf: date, currencySummary: currencySummarySchema.array()};
export const dashboardSchema = z.object({...summary, upcomingRenewals: planPage, dueBillingPlans: planPage, dueDrafts: invoicePage, issuedInvoices: invoicePage, unpaidInvoices: invoicePage, overdueInvoices: invoicePage});
export const customerHistorySchema = invoicePage.extend(summary);
export type ReportInvoice = z.infer<typeof reportInvoiceSchema>;
export type ReportPlan = z.infer<typeof reportPlanSchema>;
export type CurrencySummary = z.infer<typeof currencySummarySchema>;
export function getDashboard(filters: DashboardFilters, page: number, limit: number, signal?: AbortSignal) {
 return apiGet("/reports/dashboard", dashboardSchema, {query: dashboardQuery.parse({...filters,page,limit}),signal});
}
export function getCustomerHistory(filters: HistoryFilters, page: number, limit: number, signal?: AbortSignal) {
 return apiGet("/reports/customer-history", customerHistorySchema, {query: historyQuery.parse({...filters,page,limit}),signal});
}
export async function exportCustomerHistory(filters: HistoryFilters, signal?: AbortSignal): Promise<Blob> {
 const parsed = historyFiltersSchema.parse(filters);
 const query = new URLSearchParams();
 for (const [key,value] of Object.entries(parsed)) if (value !== undefined) query.set(key,value);
 const path = "/reports/customer-history/export";
 const generation = getSessionGeneration();
 const controller = new AbortController();
 const cancel = () => controller.abort();
 signal?.addEventListener("abort",cancel,{once:true});
 if (signal?.aborted) cancel();
 const timeout = setTimeout(cancel,30000);
 try {
  const response = await fetch(`${env.apiBaseUrl}${path}?${query}`,{credentials:"same-origin",cache:"no-store",redirect:"error",headers:{Accept:"text/csv"},signal:controller.signal});
  if (!response.ok) {
   const payload = await response.json().catch(() => null);
   const error = new ApiError(response.status === 422 ? "Export rejected. Narrow the filters (maximum 10,000 records) and try again." : "Unable to export customer history.",{kind:"http",method:"GET",status:response.status,code:typeof payload?.error?.code === "string" ? payload.error.code : "UNKNOWN_ERROR",requestId:response.headers.get("X-Request-Id")});
   notifySessionFailure(path,error,generation); throw error;
  }
  if (!/^text\/csv(?:\s*;|$)/i.test(response.headers.get("Content-Type") ?? "")) throw new ApiError("Invalid CSV response.",{kind:"invalid-response",method:"GET"});
  const blob = await response.blob();
  if (controller.signal.aborted || generation !== getSessionGeneration()) throw new ApiError("Export cancelled.",{kind:"cancelled",method:"GET"});
  return blob;
 } finally { clearTimeout(timeout); signal?.removeEventListener("abort",cancel); }
}
