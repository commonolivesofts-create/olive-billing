import { useQuery } from "@tanstack/react-query";
import { getDashboard, getCustomerHistory, type DashboardFilters, type HistoryFilters } from "../api/reports";
import { listCustomers } from "../api/masters";
export function useDashboard(filters: DashboardFilters, page = 1, limit = 25) {
 return useQuery({queryKey:["reports","dashboard",filters,page,limit],queryFn:({signal})=>getDashboard(filters,page,limit,signal),staleTime:0});
}
export function useCustomerHistory(filters: HistoryFilters,page: number,limit: number) {
 return useQuery({queryKey:["reports","history",filters,page,limit],queryFn:({signal})=>getCustomerHistory(filters,page,limit,signal),staleTime:0});
}
export function useReportCustomers() {
 return useQuery({queryKey:["masters","report-customers"],queryFn:async ({signal})=>{
  const rows = [];
  for(let page=1;page<=1000000;page++) {
   const result=await listCustomers({page,limit:100,status:"all",sortBy:"name",sortOrder:"asc"},signal);
   rows.push(...result.data);
   if(!result.pagination.hasNextPage) return rows;
  }
  throw new Error("Customer list exceeds supported pagination.");
 }});
}
