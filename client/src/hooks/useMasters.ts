import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { getSessionGeneration } from "../api/sessionEvents";
import {
  createCustomer,
  createService,
  createTaxRate,
  listCustomers,
  listServices,
  listTaxRates,
  updateCustomer,
  updateCustomerStatus,
  updateService,
  updateServiceStatus,
  updateTaxRate,
  updateTaxRateStatus,
} from "../api/masters";
import type {
  CustomerInput,
  MasterKind,
  MasterListParams,
  ServiceInput,
  TaxRateInput,
} from "../api/masters.schemas";

export const mastersQueryKeys = {
  all: ["masters"] as const,
  list: (kind: MasterKind, params: MasterListParams) =>
    ["masters", kind, "list", params] as const,
  taxRateOptions: ["masters", "tax-rates", "options"] as const,
};

export function useMasterListQuery(kind: MasterKind, params: MasterListParams, allPages = false) {
  return useQuery({
    queryKey: [...mastersQueryKeys.list(kind, params), allPages],
    queryFn: async ({ signal }) => {
      const load = (page: number) => {
        const input = { ...params, page };
        switch (kind) {
          case "customers": return listCustomers(input, signal);
          case "services": return listServices(input, signal);
          case "tax-rates": return listTaxRates(input, signal);
        }
      };
      const first = await load(params.page ?? 1);
      if (!allPages) return first;
      const data = [...first.data];
      let result = first;
      for (let page = (params.page ?? 1) + 1; result.pagination.hasNextPage; page++) {
        if (page > 1000000) throw new Error("Master list exceeds supported pagination.");
        result = await load(page);
        data.push(...result.data);
      }
      return { ...first, data };
    },
    placeholderData: keepPreviousData,
  });
}

export function useTaxRateOptionsQuery(enabled = true) {
  return useQuery({
    queryKey: mastersQueryKeys.taxRateOptions,
    queryFn: async ({ signal }) => {
      const rows = [];
      for (let page = 1; page <= 1000000; page++) {
        const result = await listTaxRates({ page, limit: 100, status: "all", sortBy: "name", sortOrder: "asc" }, signal);
        rows.push(...result.data);
        if (!result.pagination.hasNextPage) return rows;
      }
      throw new Error("Tax rate list exceeds supported pagination.");
    },
    enabled,
  });
}

export type CreateMasterPayload =
  | { kind: "customers"; input: CustomerInput }
  | { kind: "services"; input: ServiceInput }
  | { kind: "tax-rates"; input: TaxRateInput };

export type UpdateMasterPayload =
  | { kind: "customers"; id: string; input: CustomerInput }
  | { kind: "services"; id: string; input: ServiceInput }
  | { kind: "tax-rates"; id: string; input: TaxRateInput };

export interface MasterStatusPayload {
  kind: MasterKind;
  id: string;
  active: boolean;
}

export function useCreateMasterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async (payload: CreateMasterPayload) => {
      switch (payload.kind) {
        case "customers":
          return createCustomer(payload.input);
        case "services":
          return createService(payload.input);
        case "tax-rates":
          return createTaxRate(payload.input);
      }
    },
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: mastersQueryKeys.all });
    },
  });
}

export function useUpdateMasterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async (payload: UpdateMasterPayload) => {
      switch (payload.kind) {
        case "customers":
          return updateCustomer(payload.id, payload.input);
        case "services":
          return updateService(payload.id, payload.input);
        case "tax-rates":
          return updateTaxRate(payload.id, payload.input);
      }
    },
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: mastersQueryKeys.all });
    },
  });
}

export function useUpdateMasterStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async (payload: MasterStatusPayload) => {
      switch (payload.kind) {
        case "customers":
          return updateCustomerStatus(payload.id, payload.active);
        case "services":
          return updateServiceStatus(payload.id, payload.active);
        case "tax-rates":
          return updateTaxRateStatus(payload.id, payload.active);
      }
    },
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: mastersQueryKeys.all });
    },
  });
}
