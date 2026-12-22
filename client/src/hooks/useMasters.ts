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

export function useMasterListQuery(kind: MasterKind, params: MasterListParams) {
  return useQuery({
    queryKey: mastersQueryKeys.list(kind, params),
    queryFn: async ({ signal }) => {
      switch (kind) {
        case "customers":
          return listCustomers(params, signal);
        case "services":
          return listServices(params, signal);
        case "tax-rates":
          return listTaxRates(params, signal);
      }
    },
    placeholderData: keepPreviousData,
  });
}

export function useTaxRateOptionsQuery(enabled = true) {
  return useQuery({
    queryKey: mastersQueryKeys.taxRateOptions,
    queryFn: async ({ signal }) =>
      (
        await listTaxRates(
          {
            page: 1,
            limit: 100,
            status: "all",
            sortBy: "name",
            sortOrder: "asc",
          },
          signal,
        )
      ).data,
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
