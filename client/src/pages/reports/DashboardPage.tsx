import { useState } from "react";
import { Link } from "react-router";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import LoadingState from "../../components/ui/LoadingState";
import ErrorState from "../../components/ui/ErrorState";
import Pagination from "../../components/ui/Pagination";
import { getSafeErrorMessage } from "../../api/errors";
import { type DashboardFilters } from "../../api/reports";
import { useDashboard } from "../../hooks/useReports";
import { ReportFilters, ReportSummary, ReportInvoices, ReportPlans } from "./ReportComponents";
const sections=[ ["upcomingRenewals","Upcoming renewals"],["dueBillingPlans","Due billing plans"],["dueDrafts","Due drafts"],["issuedInvoices","Issued invoices"],["unpaidInvoices","Unpaid invoices"],["overdueInvoices","Overdue invoices"] ] as const;
function DashboardSection({section,title,filters}:{section:typeof sections[number][0];title:string;filters:DashboardFilters}) {
 const [page,setPage]=useState(1);const [limit,setLimit]=useState(25);
 const query=useDashboard(filters,page,limit);const data=query.data?.data;
 return <section className="mb-5 min-w-0" aria-label={title}><h2 className="ui-section-title mb-2">{title}</h2>{query.isPending?<LoadingState title={`Loading ${title.toLowerCase()}…`}/>:query.isError?<ErrorState description={getSafeErrorMessage(query.error)} onRetry={()=>void query.refetch()}/>:data&&<>{section==="upcomingRenewals"||section==="dueBillingPlans"?<ReportPlans title={title} rows={data[section].items}/>:<ReportInvoices title={title} rows={data[section].items}/>}<Pagination page={page} pageSize={limit} totalRecords={data[section].pagination.totalRecords} disabled={query.isFetching} onPageChange={setPage} onPageSizeChange={v=>{setLimit(v);setPage(1);}}/></>}</section>;
}
export default function DashboardPage(){
 const [filters,setFilters]=useState<DashboardFilters>({});const query=useDashboard(filters);
 return <><Breadcrumb items={[{label:"Dashboard"}]}/><PageHeader title="Dashboard" description="Billing overview and receivables" actions={<Link className="ui-button ui-button-secondary" to="/reports">Customer billing history</Link>}/><ReportFilters onApply={setFilters}/><p className="text-label text-muted mb-3">Renewals default to a 30-day horizon. Due drafts are ready for review based on invoice date. Lists overlap; reminders do not generate or issue documents.</p>{query.isPending?<LoadingState title="Loading dashboard…"/>:query.isError?<ErrorState description={getSafeErrorMessage(query.error)} onRetry={()=>void query.refetch()}/>:query.data&&<ReportSummary rows={query.data.data.currencySummary} asOf={query.data.data.asOf}/>}{sections.map(([section,title])=><DashboardSection key={section+JSON.stringify(filters)} section={section} title={title} filters={filters}/>)}</>;
}
