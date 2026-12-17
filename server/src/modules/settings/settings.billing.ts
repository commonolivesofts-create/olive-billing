/** Rules for changing billing settings after documents have been issued. */
export interface BillingSeriesInput {
 financialYear:string;invoicePrefix:string;creditNotePrefix:string;debitNotePrefix:string;startingNumber:number;padding:number;
}
export interface IssuedSeries {document_type:unknown;prefix:unknown;last_issued_number:unknown}
export function issuedSeriesConflicts(next:BillingSeriesInput,previous:Record<string,unknown>|null,series:IssuedSeries[]):boolean {
 const issued=series.filter(row=>row.last_issued_number!==null&&row.last_issued_number!==undefined);
 if(issued.length===0)return false;
 const prefixes:Record<string,string>={INVOICE:next.invoicePrefix,CREDIT_NOTE:next.creditNotePrefix,DEBIT_NOTE:next.debitNotePrefix};
 if(!previous)return true; // Cannot reconstruct a previously issued configuration safely.
 const sameYear=previous.financialYear===next.financialYear;
 if(sameYear && (previous.startingNumber!==next.startingNumber||previous.padding!==next.padding))return true;
 for(const row of issued){
  const type=String(row.document_type);
  if(!(type in prefixes)||row.prefix!==prefixes[type])return true;
  if(sameYear){
   const field=type==='INVOICE'?'invoicePrefix':type==='CREDIT_NOTE'?'creditNotePrefix':'debitNotePrefix';
   if(previous[field]!==next[field])return true;
  }
 }
 return false;
}
