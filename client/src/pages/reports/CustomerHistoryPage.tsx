import { useEffect, useRef, useState } from "react";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import LoadingState from "../../components/ui/LoadingState";
import ErrorState from "../../components/ui/ErrorState";
import Pagination from "../../components/ui/Pagination";
import { getSafeErrorMessage } from "../../api/errors";
import { exportCustomerHistory, type HistoryFilters } from "../../api/reports";
import { useCustomerHistory } from "../../hooks/useReports";
import { ReportFilters, ReportSummary, ReportInvoices } from "./ReportComponents";
export default function CustomerHistoryPage(){
 const [filters,setFilters]=useState<HistoryFilters>({});const [page,setPage]=useState(1);const [limit,setLimit]=useState(25);const [exporting,setExporting]=useState(false);const [error,setError]=useState("");const active=useRef<AbortController|null>(null);
 const query=useCustomerHistory(filters,page,limit);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function download(){if(active.current)return;const controller=new AbortController();active.current=controller;setExporting(true);setError("");try{const blob=await exportCustomerHistory(filters,controller.signal);if(controller.signal.aborted)return;const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="customer-billing-history.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(!controller.signal.aborted)setError(getSafeErrorMessage(e));}finally{active.current=null;if(!controller.signal.aborted)setExporting(false);}}
 return <><Breadcrumb items={[{label:"Reports"},{label:"Customer billing history"}]}/><PageHeader title="Customer billing history" description="Invoice history, billing continuity and current settlement balances" actions={<Button disabled={exporting||query.isPending||query.isError} onClick={()=>void download()}>{exporting?"Exporting…":"Export CSV"}</Button>}/><ReportFilters history onApply={v=>{active.current?.abort();setExporting(false);setFilters(v);setPage(1);setError("");}}/>{error&&<p role="alert" className="text-error mb-3">{error}</p>}<p className="text-label text-muted mb-3">CSV exports all matching invoices (up to 10,000), not just the current page. Import identifier columns as text.</p>{query.isPending?<LoadingState title="Loading customer history…"/>:query.isError?<ErrorState description={getSafeErrorMessage(query.error)} onRetry={()=>void query.refetch()}/>:query.data&&<><ReportSummary rows={query.data.data.currencySummary} asOf={query.data.data.asOf}/><ReportInvoices title="Customer invoice history" rows={query.data.data.items}/><Pagination page={page} pageSize={limit} totalRecords={query.data.data.pagination.totalRecords} disabled={query.isFetching} onPageChange={setPage} onPageSizeChange={v=>{setLimit(v);setPage(1);}}/></>}</>;
}
