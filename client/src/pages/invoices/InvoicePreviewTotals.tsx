import type { InvoicePreview } from "../../api/invoices.schemas";
export default function InvoicePreviewTotals({ preview, currency }: { preview: InvoicePreview; currency: string }) {
  const rows = [["Subtotal", preview.totals.subtotal], ["Discount", preview.totals.discountTotal], ["Taxable amount", preview.totals.taxableTotal], ["CGST", preview.totals.cgstTotal], ["SGST / UTGST", preview.totals.sgstUtgstTotal], ["IGST", preview.totals.igstTotal], ["Round off", preview.totals.roundOff], ["Grand total", preview.totals.grandTotal]];
  return <section className="ui-panel p-4" aria-label="Invoice preview"><h2 className="ui-section-title mb-2">Preview</h2><p>Financial year: {preview.financialYear}</p><dl className="grid gap-3 sm:grid-cols-2">{rows.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className="font-semibold tabular-nums">{currency} {amount}</dd></div>)}<div><dt>Total in INR</dt><dd>INR {preview.totals.totalInr}</dd></div></dl></section>;
}
