import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { listInvoices, type InvoiceListParams } from "../../api/invoices";

export const invoiceQueryKeys = {
  all: ["invoices"] as const,
  list: (params: InvoiceListParams) => ["invoices", "list", params] as const,
};

export function useInvoiceListQuery(
  params: InvoiceListParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: invoiceQueryKeys.list(params),
    queryFn: async ({ signal }) => {
      return listInvoices(params, signal);
    },
    placeholderData: keepPreviousData,
    enabled,
  });
}
