import type {PoolConnection,RowDataPacket} from 'mysql2/promise';
import {settlement} from './money.js';
export const ledgerJoins=` LEFT JOIN (SELECT invoice_id,SUM(received_amount) received,SUM(tds_amount) tds FROM invoice_payments WHERE status='ACTIVE' GROUP BY invoice_id) p ON p.invoice_id=i.id LEFT JOIN (SELECT invoice_id,SUM(IF(type='CREDIT',total,0)) credit,SUM(IF(type='DEBIT',total,0)) debit FROM adjustment_notes WHERE status='ISSUED' GROUP BY invoice_id) a ON a.invoice_id=i.id `;
export const ledgerColumns='COALESCE(p.received,0) AS received,COALESCE(p.tds,0) AS tds,COALESCE(a.credit,0) AS credit,COALESCE(a.debit,0) AS debit';
export const balanceSQL='(i.grand_total+COALESCE(a.debit,0)-COALESCE(a.credit,0)-COALESCE(p.received,0)-COALESCE(p.tds,0))';
export const statusSQL=`CASE WHEN i.status<>'ISSUED' THEN 'NOT_APPLICABLE' WHEN ${balanceSQL}=0 THEN 'PAID' WHEN COALESCE(p.received,0)+COALESCE(p.tds,0)>0 THEN 'PARTIAL' ELSE 'UNPAID' END`;
export async function ledger(c:PoolConnection,r:RowDataPacket){
 if(r.status!=='ISSUED')return settlement('0','0','0','0','0',r.status,'');
 const [ps]=await c.execute<RowDataPacket[]>("SELECT received_amount,tds_amount FROM invoice_payments WHERE invoice_id=? AND status='ACTIVE' FOR UPDATE",[String(r.id)]);
 const [ns]=await c.execute<RowDataPacket[]>("SELECT type,total FROM adjustment_notes WHERE invoice_id=? AND status='ISSUED' FOR UPDATE",[String(r.id)]);
 const {cents,money}=await import('./money.js');
 const sum=(arr:RowDataPacket[],field:string)=>money(arr.reduce((s,x)=>s+cents(x[field]),0n));
 return settlement(String(r.grand_total??(typeof r.totals==='string'?JSON.parse(r.totals):r.totals).grandTotal),sum(ns.filter(x=>x.type==='CREDIT'),'total'),sum(ns.filter(x=>x.type==='DEBIT'),'total'),sum(ps,'received_amount'),sum(ps,'tds_amount'),r.status,String(r.due_date).slice(0,10));
}
