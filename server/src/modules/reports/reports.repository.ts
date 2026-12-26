import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../database/pool.js';
import { AppError } from '../../utils/app-error.js';
import { addDays, businessDate } from '../billing-plans/schedule.js';
import { ledgerJoins, ledgerColumns, balanceSQL, statusSQL } from '../settlements/ledger.js';
import { settlement, money } from '../settlements/money.js';
import type { DashboardQuery, HistoryQuery, HistoryFilters } from './reports.schemas.js';

type Bind = string | number;
type Page = { page: number; limit: number };
type Where = { sql: string; args: Bind[] };
const issued = "i.status='ISSUED'";
const draft = "i.status='DRAFT'";
const unpaid = `(${issued} AND ${balanceSQL}>0)`;
const overdue = `(${unpaid} AND i.due_date<?)`;
const dueDraft = `(${draft} AND i.invoice_date<=?)`;
export const EXPORT_LIMIT = 10000;

// All sections, counts and totals use one explicitly read-only consistent snapshot,
// even when the database's default isolation level has been changed.
async function readSnapshot<T>(work: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await pool.getConnection();
  let started = false, reusable = false;
  try {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await c.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    started = true;
    const result = await work(c);
    await c.commit();
    reusable = true;
    return result;
  } catch (error) {
    if (started) {
      try { await c.rollback(); } catch { /* discard failed connection */ }
    }
    throw error;
  } finally {
    if (reusable) c.release(); else c.destroy();
  }
}
async function rows(c: PoolConnection, sql: string, args: Bind[] = []) {
  const [result] = await c.execute<RowDataPacket[]>(sql, args);
  return result;
}
const id = (v: unknown) => v == null ? null : String(v);
const str = (v: unknown) => String(v);
const count = (v: unknown) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid report count');
  return n;
};
// SUM(DECIMAL(20,2)) can have more digits than an individual invoice.
export function exactMoney(v: unknown): string {
  const s = String(v);
  if (!/^-?\d{1,65}(?:\.\d{1,2})?$/.test(s)) throw new Error('Invalid report amount');
  const [w, f = ''] = s.replace(/^-/, '').split('.');
  return money((s.startsWith('-') ? -1n : 1n) * (BigInt(w) * 100n + BigInt(f.padEnd(2, '0'))));
}

export function invoiceWhere(q: HistoryFilters): Where {
  const clauses = ['1=1'], args: Bind[] = [];
  for (const [field, op, value] of [
    ['i.customer_id', '=', q.customerId], ['i.currency', '=', q.currency],
    ['i.invoice_date', '>=', q.dateFrom], ['i.invoice_date', '<=', q.dateTo],
    ['i.financial_year', '=', q.financialYear], ['i.status', '=', q.status],
    ['i.period_end', '>=', q.periodFrom], ['i.period_start', '<=', q.periodTo],
    [`(${statusSQL})`, '=', q.paymentStatus],
  ] as const) {
    if (value !== undefined) { clauses.push(field + op + '?'); args.push(value); }
  }
  return { sql: clauses.join(' AND '), args };
}
const invoiceFrom = ' FROM invoices i JOIN customers c ON c.id=i.customer_id ' + ledgerJoins;
const rowFrom = invoiceFrom + ' LEFT JOIN billing_plans bp ON bp.id=i.billing_plan_id LEFT JOIN billing_cycles bc ON bc.invoice_id=i.id';
const invoiceColumns = "i.id,i.customer_id,i.billing_plan_id,i.source_invoice_id,i.invoice_no,i.document_type,i.financial_year,i.invoice_date,i.due_date,i.period_start,i.period_end,i.currency,i.status,i.grand_total," +
  ledgerColumns + ",COALESCE(JSON_UNQUOTE(JSON_EXTRACT(i.issued_snapshot,'$.customer.name')),c.name) customer_name," +
  'bp.name plan_name,bp.predecessor_plan_id,bp.previous_invoice_reference,bc.id cycle_id,bc.scheduled_date';

export function mapInvoice(r: RowDataPacket, asOf: string) {
  // Same amounts/status as P10/P11; use one captured business date for the entire report.
  const s = settlement(str(r.grand_total), str(r.credit), str(r.debit), str(r.received), str(r.tds), r.status, str(r.due_date));
  if (s.balance !== null && s.balance.startsWith('-')) throw new Error('Negative invoice balance requires reconciliation');
  return {
    id: str(r.id), customerId: str(r.customer_id), customerName: str(r.customer_name),
    invoiceNo: id(r.invoice_no), documentType: str(r.document_type), financialYear: str(r.financial_year),
    invoiceDate: str(r.invoice_date), dueDate: str(r.due_date), periodStart: id(r.period_start), periodEnd: id(r.period_end),
    currency: str(r.currency), status: str(r.status), grandTotal: exactMoney(r.grand_total),
    billingPlanId: id(r.billing_plan_id), billingPlanName: id(r.plan_name), predecessorPlanId: id(r.predecessor_plan_id),
    sourceInvoiceId: id(r.source_invoice_id), previousInvoiceReference: id(r.previous_invoice_reference), billingCycleId: id(r.cycle_id), scheduledDate: id(r.scheduled_date),
    ...s, overdue: s.balance !== null && s.balance !== '0.00' && str(r.due_date) < asOf,
  };
}
type InvoiceRow = ReturnType<typeof mapInvoice>;
function pageResult<T>(items: T[], n: number, q: Page) {
  const totalPages = Math.ceil(n / q.limit);
  return { items, pagination: { page: q.page, limit: q.limit, totalRecords: n, totalPages,
    hasNextPage: q.page < totalPages, hasPreviousPage: q.page > 1 && n > 0 } };
}
async function invoicePage(c: PoolConnection, w: Where, q: Page, n: number, asOf: string) {
  const data = n === 0 ? [] : await rows(c, 'SELECT ' + invoiceColumns + rowFrom +
    ' WHERE ' + w.sql + ' ORDER BY i.invoice_date DESC,i.id DESC LIMIT ? OFFSET ?',
    [...w.args, q.limit, (q.page - 1) * q.limit]);
  return pageResult(data.map(r => mapInvoice(r, asOf)), n, q);
}
const sum = (sql: string) => `COALESCE(SUM(CASE WHEN ${issued} THEN ${sql} ELSE 0 END),0)`;
const nwhen = (sql: string) => `COUNT(CASE WHEN ${sql} THEN 1 END)`;

async function totals(c: PoolConnection, w: Where, asOf: string) {
  const found = await rows(c, `SELECT i.currency,COUNT(*) invoice_count,
    ${nwhen(dueDraft)} due_draft_count,${nwhen(draft)} draft_count,
    ${nwhen(issued)} issued_count,${nwhen(unpaid)} unpaid_count,${nwhen(overdue)} overdue_count,
    ${nwhen(`${issued} AND ${balanceSQL}=0`)} paid_count,
    ${nwhen(`${issued} AND ${balanceSQL}<0`)} negative_count,
    ${sum('i.grand_total')} issued_total,${sum('COALESCE(a.debit,0)')} debit_total,
    ${sum('COALESCE(a.credit,0)')} credit_total,${sum('COALESCE(p.received,0)')} received_total,
    ${sum('COALESCE(p.tds,0)')} tds_total,${sum(balanceSQL)} outstanding_total,
    COALESCE(SUM(CASE WHEN ${overdue} THEN ${balanceSQL} ELSE 0 END),0) overdue_total
    ${invoiceFrom} WHERE ${w.sql} GROUP BY i.currency ORDER BY i.currency`, [asOf, asOf, asOf, ...w.args]);
  return found.map(r => {
    if (count(r.negative_count) !== 0) throw new Error('Negative invoice balance requires reconciliation');
    return { currency: str(r.currency), invoiceCount: count(r.invoice_count), draftCount: count(r.draft_count),
      dueDraftCount: count(r.due_draft_count), issuedCount: count(r.issued_count), unpaidCount: count(r.unpaid_count),
      overdueCount: count(r.overdue_count), paidCount: count(r.paid_count),
      issuedTotal: exactMoney(r.issued_total), debitTotal: exactMoney(r.debit_total), creditTotal: exactMoney(r.credit_total),
      receivedTotal: exactMoney(r.received_total), tdsTotal: exactMoney(r.tds_total),
      outstandingTotal: exactMoney(r.outstanding_total), overdueTotal: exactMoney(r.overdue_total) };
  });
}
type CurrencyTotal = Awaited<ReturnType<typeof totals>>[number];
const totalCount = (s: CurrencyTotal[], key: 'invoiceCount'|'dueDraftCount'|'issuedCount'|'unpaidCount'|'overdueCount') =>
  count(s.reduce((n,r) => n + r[key], 0));
function and(w: Where, sql: string, ...args: Bind[]): Where {
  return { sql: w.sql + ' AND ' + sql, args: [...w.args, ...args] };
}
async function plans(c: PoolConnection, q: DashboardQuery, asOf: string, kind: 'RENEWAL'|'DUE') {
  const dateColumn = kind === 'RENEWAL' ? 'bp.end_date' : 'bp.next_bill_date';
  const clauses = kind === 'RENEWAL'
    ? ["bp.status IN ('ACTIVE','PAUSED','COMPLETED')", 'bp.end_date>=?', 'bp.end_date<=?']
    : ["bp.status='ACTIVE'", 'bp.next_bill_date<=?'];
  const renewalStart = q.dateFrom && q.dateFrom > asOf ? q.dateFrom : asOf;
  const args: Bind[] = kind === 'RENEWAL' ? [asOf, q.dateTo ?? addDays(renewalStart,30)] : [asOf];
  if (q.dateFrom) { clauses.push(dateColumn+'>=?'); args.push(q.dateFrom); }
  if (kind === 'DUE' && q.dateTo) { clauses.push(dateColumn+'<=?'); args.push(q.dateTo); }
  if (q.customerId) { clauses.push('bp.customer_id=?'); args.push(q.customerId); }
  if (q.currency) { clauses.push('bp.currency=?'); args.push(q.currency); }
  const from = ' FROM billing_plans bp JOIN customers c ON c.id=bp.customer_id WHERE '+clauses.join(' AND ');
  const n = count((await rows(c, 'SELECT COUNT(*) n'+from,args))[0].n);
  const found = n === 0 ? [] : await rows(c,
    'SELECT bp.id,bp.customer_id,c.name customer_name,bp.name,bp.status,bp.currency,bp.start_date,bp.end_date,bp.next_period_start,bp.next_bill_date,bp.predecessor_plan_id'+from+
    ' ORDER BY '+dateColumn+',bp.id LIMIT ? OFFSET ?', [...args,q.limit,(q.page-1)*q.limit]);
  return pageResult(found.map(r=>({ id:str(r.id), customerId:str(r.customer_id),customerName:str(r.customer_name),
    name:str(r.name), status:str(r.status), currency:str(r.currency), startDate:str(r.start_date), endDate:id(r.end_date),
    nextPeriodStart:id(r.next_period_start), nextBillDate:id(r.next_bill_date), predecessorPlanId:id(r.predecessor_plan_id) })),n,q);
}

export function dashboard(q: DashboardQuery) {
  const asOf = businessDate();
  return readSnapshot(async c => {
    const w = invoiceWhere(q);
    const summary = await totals(c,w,asOf);
    return { asOf, currencySummary: summary,
      upcomingRenewals: await plans(c,q,asOf,'RENEWAL'),
      dueBillingPlans: await plans(c,q,asOf,'DUE'),
      dueDrafts: await invoicePage(c,and(w,dueDraft,asOf),q,totalCount(summary,'dueDraftCount'),asOf),
      issuedInvoices: await invoicePage(c,and(w,issued),q,totalCount(summary,'issuedCount'),asOf),
      unpaidInvoices: await invoicePage(c,and(w,unpaid),q,totalCount(summary,'unpaidCount'),asOf),
      overdueInvoices: await invoicePage(c,and(w,overdue,asOf),q,totalCount(summary,'overdueCount'),asOf) };
  });
}
export function customerHistory(q: HistoryQuery) {
  const asOf = businessDate();
  return readSnapshot(async c => {
    const w = invoiceWhere(q), summary = await totals(c,w,asOf);
    return { asOf, currencySummary: summary, ...await invoicePage(c,w,q,totalCount(summary,'invoiceCount'),asOf) };
  });
}
export function exportHistory(q: HistoryFilters) {
  const asOf = businessDate();
  return readSnapshot(async c => {
    const w = invoiceWhere(q);
    // Same filters and ordering as history; reject over-limit, never silently truncate.
    const found = await rows(c, 'SELECT '+invoiceColumns+rowFrom+' WHERE '+w.sql+
      ' ORDER BY i.invoice_date DESC,i.id DESC LIMIT ?', [...w.args,EXPORT_LIMIT+1]);
    if (found.length > EXPORT_LIMIT)
      throw new AppError(422,'VALIDATION_ERROR','Export exceeds 10000 invoices. Narrow the filters.');
    return found.map(r=>mapInvoice(r,asOf));
  });
}
export type { InvoiceRow };
