import type { InvoiceRow } from './reports.repository.js';

// RFC 4180 quoting and spreadsheet formula protection for untrusted text.
export function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[\s\u0000-\u001F\u007F\uFEFF]*[=+\-@＝＋－＠]/u.test(s) || /^[\u0000-\u001F\u007F]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
const columns: (keyof InvoiceRow)[] = [
  'id','customerId','customerName','invoiceNo','documentType','financialYear',
  'invoiceDate','dueDate','periodStart','periodEnd','currency','status','grandTotal',
  'debitTotal','creditTotal','receivedTotal','tdsTotal','balance','paymentStatus','overdue',
  'billingPlanId','billingPlanName','predecessorPlanId','sourceInvoiceId','previousInvoiceReference','billingCycleId','scheduledDate',
];
export function historyCsv(items: InvoiceRow[]): string {
  return '\uFEFF' + [columns.join(','), ...items.map(row=>columns.map(key=>csvCell(row[key])).join(','))].join('\r\n') + '\r\n';
}
