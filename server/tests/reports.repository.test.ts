import type { RowDataPacket } from 'mysql2/promise';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({getConnection:vi.fn(),businessDate:vi.fn(()=> '2026-12-25')}));
vi.mock('../src/database/pool.js',()=>({pool:{getConnection:m.getConnection}}));
vi.mock('../src/modules/billing-plans/schedule.js',async importOriginal=>({
  ...await importOriginal<typeof import('../src/modules/billing-plans/schedule.js')>(),businessDate:m.businessDate,
}));
import { dashboard, customerHistory, exportHistory, exactMoney, invoiceWhere, mapInvoice, EXPORT_LIMIT } from '../src/modules/reports/reports.repository.js';
import { dashboardSchema, historySchema, exportSchema } from '../src/modules/reports/reports.schemas.js';
import { csvCell, historyCsv } from '../src/modules/reports/reports.csv.js';

const invoice=(overrides:Record<string,unknown>={})=>({
  id:'18446744073709551615',customer_id:'8',customer_name:'Customer "A"',invoice_no:'INV-1',
  document_type:'BILLING_PERIOD',financial_year:'2026-27',invoice_date:'2026-12-01',due_date:'2026-12-24',
  period_start:'2026-12-01',period_end:'2026-12-31',currency:'INR',status:'ISSUED',
  grand_total:'1000.00',credit:'100.00',debit:'50.00',received:'500.00',tds:'50.00',
  billing_plan_id:'2',source_invoice_id:'13',plan_name:'AMC',predecessor_plan_id:'1',cycle_id:'4',scheduled_date:'2026-12-01',
  ...overrides,
}) as RowDataPacket;
const group=(overrides:Record<string,unknown>={})=>({currency:'INR',invoice_count:'3',draft_count:'1',due_draft_count:'1',
  issued_count:'2',unpaid_count:'1',overdue_count:'1',paid_count:'1',negative_count:'0',
  issued_total:'2000.00',debit_total:'50.00',credit_total:'100.00',received_total:'1500.00',tds_total:'50.00',
  outstanding_total:'400.00',overdue_total:'400.00',...overrides});
const makeConnection=()=>{
  const c={query:vi.fn().mockResolvedValue([]),execute:vi.fn(),commit:vi.fn().mockResolvedValue(undefined),
    rollback:vi.fn().mockResolvedValue(undefined),release:vi.fn(),destroy:vi.fn()};
  m.getConnection.mockResolvedValue(c);
  return c;
};
let c:ReturnType<typeof makeConnection>;
beforeEach(()=>{c=makeConnection();});
describe('exact invoice reporting and filters',()=>{
  it('uses Package 03 ledger and preserves bigint IDs, linked plan, cycle and source invoice',()=>{
    const r=mapInvoice(invoice(),'2026-12-25');
    expect(r).toMatchObject({id:'18446744073709551615',balance:'400.00',paymentStatus:'PARTIAL',overdue:true,
      receivedTotal:'500.00',tdsTotal:'50.00',creditTotal:'100.00',debitTotal:'50.00',
      billingPlanId:'2',predecessorPlanId:'1',sourceInvoiceId:'13',billingCycleId:'4'});
  });
  it('does not call a due-today invoice overdue',()=>expect(mapInvoice(invoice({due_date:'2026-12-25'}),'2026-12-25').overdue).toBe(false));
  it.each(['DRAFT','PENDING_IRN','CANCELLED'])('does not show outstanding or applicable payment status for %s',status=>{
    expect(mapInvoice(invoice({status}),'2026-12-25')).toMatchObject({balance:null,paymentStatus:'NOT_APPLICABLE',overdue:false});
  });
  it('full credit means settled, not cash paid',()=>expect(mapInvoice(invoice({credit:'1000.00',debit:'0',received:'0',tds:'0'}),'2026-12-25'))
    .toMatchObject({balance:'0.00',receivedTotal:'0.00',paymentStatus:'PAID',overdue:false}));
  it('positive balance without cash/TDS follows existing UNPAID status',()=>expect(mapInvoice(invoice({received:'0',tds:'0'}),'2026-12-25').paymentStatus).toBe('UNPAID'));
  it('rejects corrupt negative settlement',()=>expect(()=>mapInvoice(invoice({credit:'2000.00'}),'2026-12-25')).toThrow('Negative invoice balance'));
  it('normalizes SQL decimal sums beyond JavaScript safe integer',()=>expect(exactMoney('123456789012345678901234.10')).toBe('123456789012345678901234.10'));
  it('rejects invalid or imprecise amount',()=>{expect(()=>exactMoney('1.001')).toThrow();expect(()=>exactMoney('1e6')).toThrow();});
  it('binds customer, currency, invoice date, FY, status and overlapping service period',()=>{
    const f=historySchema.parse({customerId:'8',currency:'USD',dateFrom:'2026-04-01',dateTo:'2026-12-31',
      financialYear:'2026-27',status:'ISSUED',periodFrom:'2026-05-01',periodTo:'2026-05-31',paymentStatus:'PARTIAL'});
    const w=invoiceWhere(f);
    expect(w.args).toEqual(['8','USD','2026-04-01','2026-12-31','2026-27','ISSUED','2026-05-01','2026-05-31','PARTIAL']);
    expect(w.sql).toContain('i.period_end>=?');expect(w.sql).toContain('i.period_start<=?');
    expect(w.sql).toContain('i.status=?');expect(w.sql).not.toContain('USD');
  });
});
describe('read-only reporting snapshot',()=>{
  it('returns all matching currency totals independent of page size and only active/issued adjustments count',async()=>{
    c.execute.mockResolvedValueOnce([[group(),group({currency:'USD',invoice_count:'1',draft_count:'0',due_draft_count:'0',issued_count:'1',paid_count:'0',outstanding_total:'9.00',overdue_total:'9.00'})],[]])
      .mockResolvedValueOnce([[invoice()],[]]);
    const r=await customerHistory(historySchema.parse({limit:'1'}));
    expect(r.currencySummary.map(x=>[x.currency,x.outstandingTotal])).toEqual([['INR','400.00'],['USD','9.00']]);
    expect(r.pagination).toMatchObject({totalRecords:4,totalPages:4,hasNextPage:true});
    expect(r.items).toHaveLength(1);
    expect(c.execute.mock.calls[0][0]).toContain("invoice_payments WHERE status='ACTIVE'");
    expect(c.execute.mock.calls[0][0]).toContain("adjustment_notes WHERE status='ISSUED'");
    expect(c.execute.mock.calls[0][0]).toContain('GROUP BY i.currency');
    expect(c.execute.mock.calls[1][0]).toContain('ORDER BY i.invoice_date DESC,i.id DESC LIMIT ? OFFSET ?');
    expect(c.query.mock.calls).toEqual([['SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'],['START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY']]);
    expect(c.commit).toHaveBeenCalledOnce();expect(c.release).toHaveBeenCalledOnce();
  });
  it('returns each dashboard section with its own count and uses business date on appropriate columns',async()=>{
    c.execute.mockResolvedValueOnce([[group()],[]])
      .mockResolvedValueOnce([[{n:'1'}],[]]).mockResolvedValueOnce([[{id:'2',customer_id:'8',customer_name:'A',name:'AMC',status:'ACTIVE',currency:'INR',start_date:'2026-01-01',end_date:'2026-12-31',next_period_start:'2026-12-01',next_bill_date:'2026-12-01'}],[]])
      .mockResolvedValueOnce([[{n:'0'}],[]])
      .mockResolvedValueOnce([[invoice({status:'DRAFT',invoice_no:null})],[]])
      .mockResolvedValueOnce([[invoice()],[]]).mockResolvedValueOnce([[invoice()],[]]).mockResolvedValueOnce([[invoice()],[]]);
    const r=await dashboard(dashboardSchema.parse({customerId:'8',currency:'INR'}));
    expect(r.asOf).toBe('2026-12-25');
    expect(r.upcomingRenewals.pagination.totalRecords).toBe(1);
    expect(r.dueBillingPlans.pagination.totalRecords).toBe(0);
    expect(r.dueDrafts.pagination.totalRecords).toBe(1);
    expect(r.issuedInvoices.pagination.totalRecords).toBe(2);
    expect(r.unpaidInvoices.pagination.totalRecords).toBe(1);
    expect(r.overdueInvoices.pagination.totalRecords).toBe(1);
    expect(c.execute.mock.calls[1][1]).toEqual(['2026-12-25','2027-01-24','8','INR']);
    expect(c.execute.mock.calls[1][0]).toContain("bp.status IN ('ACTIVE','PAUSED','COMPLETED')");
    expect(c.execute.mock.calls[3][0]).toContain("bp.status='ACTIVE'");
    expect(c.execute.mock.calls[4][0]).toContain("i.status='DRAFT' AND i.invoice_date<=?");
    expect(c.execute.mock.calls[7][0]).toContain('i.due_date<?');
    expect(c.execute.mock.calls[7][1]).toEqual(['8','INR','2026-12-25',25,0]);
  });
  it('empty results have empty sections, no fake financial totals',async()=>{
    c.execute.mockResolvedValueOnce([[],[]]).mockResolvedValueOnce([[{n:'0'}],[]]).mockResolvedValueOnce([[{n:'0'}],[]]);
    const r=await dashboard(dashboardSchema.parse({}));
    expect(r.currencySummary).toEqual([]);expect(r.issuedInvoices.items).toEqual([]);
    expect(r.issuedInvoices.pagination.totalPages).toBe(0);expect(c.execute).toHaveBeenCalledTimes(3);
  });
  it('uses requested offset on later history pages',async()=>{
    c.execute.mockResolvedValueOnce([[group()],[]]).mockResolvedValueOnce([[invoice()],[]]);
    await customerHistory(historySchema.parse({page:'2',limit:'1'}));
    expect(c.execute.mock.calls[1][1]).toEqual([1,1]);
  });
  it('fails closed and destroys connection on negative ledger summary',async()=>{
    c.execute.mockResolvedValueOnce([[group({negative_count:'1'})],[]]);
    await expect(customerHistory(historySchema.parse({}))).rejects.toThrow('Negative invoice balance');
    expect(c.rollback).toHaveBeenCalledOnce();expect(c.destroy).toHaveBeenCalledOnce();expect(c.release).not.toHaveBeenCalled();
  });
  it('discards connection if snapshot initialization fails',async()=>{
    c.query.mockRejectedValueOnce(new Error('DB unavailable'));
    await expect(customerHistory(historySchema.parse({}))).rejects.toThrow('DB unavailable');
    expect(c.destroy).toHaveBeenCalledOnce();expect(c.execute).not.toHaveBeenCalled();
  });
  it('rolls back on query failure; does not issue writes or release failed connection',async()=>{
    c.execute.mockRejectedValueOnce(new Error('query failure'));
    await expect(customerHistory(historySchema.parse({}))).rejects.toThrow('query failure');
    expect(c.rollback).toHaveBeenCalledOnce();expect(c.commit).not.toHaveBeenCalled();expect(c.destroy).toHaveBeenCalledOnce();
  });
  it('does not return an export on commit failure',async()=>{
    c.execute.mockResolvedValueOnce([[invoice()],[]]);c.commit.mockRejectedValueOnce(new Error('commit failure'));
    await expect(exportHistory(exportSchema.parse({}))).rejects.toThrow('commit failure');
    expect(c.destroy).toHaveBeenCalledOnce();expect(c.release).not.toHaveBeenCalled();
  });
  it('exports the same filtered invoice records without pagination',async()=>{
    c.execute.mockResolvedValueOnce([[invoice()],[]]);
    const r=await exportHistory(exportSchema.parse({currency:'INR',customerId:'8'}));
    expect(r[0].balance).toBe('400.00');expect(c.execute.mock.calls[0][1]).toEqual(['8','INR',EXPORT_LIMIT+1]);
  });
  it('rejects rather than truncating export over cap',async()=>{
    c.execute.mockResolvedValueOnce([Array.from({length:EXPORT_LIMIT+1},()=>invoice()),[]]);
    await expect(exportHistory(exportSchema.parse({}))).rejects.toMatchObject({statusCode:422});
  });
});
describe('CSV safety',()=>{
  it.each(['=1+2',' +cmd','-cmd','@SUM(1)','\t=1','\rfoo','\nfoo','＝1'])('protects formula-like cell %j',v=>expect(csvCell(v)).toBe('"\''+v+'"'));
  it('quotes commas, embedded double quotes, and newline',()=>expect(csvCell('A,"B"\nC')).toBe('"A,""B""\nC"'));
  it('has stable headers, exact strings, Unicode BOM and CRLF',()=>{
    const csv=historyCsv([mapInvoice(invoice({customer_name:' ग्राहक, "A"'}),'2026-12-25')]);
    expect(csv.startsWith('\uFEFFid,customerId,customerName,')).toBe(true);
    expect(csv).toContain('"18446744073709551615"');expect(csv).toContain('" ग्राहक, ""A"""');expect(csv).toContain('"400.00"');
    expect(csv.endsWith('\r\n')).toBe(true);
  });
  it('returns just the header for no matching invoices',()=>expect(historyCsv([]).split('\r\n')).toHaveLength(2));
});
