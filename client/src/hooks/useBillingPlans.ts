import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { getSessionGeneration } from "../api/sessionEvents";
import {
  createBillingPlan,
  generateBillingPlanDraft,
  getBillingPlan,
  getBillingPlanSchedule,
  listBillingPlanCycles,
  listBillingPlanEvents,
  listBillingPlans,
  listUpcomingBillingPlans,
  pauseBillingPlan,
  renewBillingPlan,
  resumeBillingPlan,
  updateBillingPlan,
} from "../api/billingPlans";
import type {
  BillingPlanCycleQuery,
  BillingPlanEventQuery,
  BillingPlanGenerateInput,
  BillingPlanInput,
  BillingPlanLifecycleInput,
  BillingPlanListQuery,
  BillingPlanProjectionQuery,
  BillingPlanRenewInput,
} from "../api/billingPlans.schemas";
import { invoiceQueryKeys } from "./useInvoices";

export const billingPlanQueryKeys = {
  all: ["billing-plans"] as const,
  list: (params: BillingPlanListQuery) => ["billing-plans", "list", params] as const,
  upcoming: (params: BillingPlanListQuery) => ["billing-plans", "upcoming", params] as const,
  detail: (id: string) => ["billing-plans", "detail", id] as const,
  schedule: (id: string, params: BillingPlanProjectionQuery) =>
    ["billing-plans", "schedule", id, params] as const,
  cycles: (id: string, params: BillingPlanCycleQuery) =>
    ["billing-plans", "cycles", id, params] as const,
  events: (id: string, params: BillingPlanEventQuery) =>
    ["billing-plans", "events", id, params] as const,
};

export function useBillingPlanListQuery(params: BillingPlanListQuery = {}, enabled = true) {
  return useQuery({
    queryKey: billingPlanQueryKeys.list(params),
    queryFn: ({ signal }) => listBillingPlans(params, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useUpcomingBillingPlansQuery(params: BillingPlanListQuery = {}, enabled = true) {
  return useQuery({
    queryKey: billingPlanQueryKeys.upcoming(params),
    queryFn: ({ signal }) => listUpcomingBillingPlans(params, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useBillingPlanDetailQuery(id: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: billingPlanQueryKeys.detail(id ?? "none"),
    queryFn: ({ signal }) => {
      if (!id) throw new Error("Billing plan ID is required.");
      return getBillingPlan(id, signal);
    },
    enabled: enabled && Boolean(id),
  });
}

export function useBillingPlanScheduleQuery(
  id: string | null | undefined,
  params: BillingPlanProjectionQuery = {},
  enabled = true,
) {
  return useQuery({
    queryKey: billingPlanQueryKeys.schedule(id ?? "none", params),
    queryFn: ({ signal }) => {
      if (!id) throw new Error("Billing plan ID is required.");
      return getBillingPlanSchedule(id, params, signal);
    },
    enabled: enabled && Boolean(id),
  });
}

export function useBillingPlanCyclesQuery(
  id: string | null | undefined,
  params: BillingPlanCycleQuery = {},
  enabled = true,
) {
  return useQuery({
    queryKey: billingPlanQueryKeys.cycles(id ?? "none", params),
    queryFn: ({ signal }) => {
      if (!id) throw new Error("Billing plan ID is required.");
      return listBillingPlanCycles(id, params, signal);
    },
    enabled: enabled && Boolean(id),
    placeholderData: keepPreviousData,
  });
}

export function useBillingPlanEventsQuery(
  id: string | null | undefined,
  params: BillingPlanEventQuery = {},
  enabled = true,
) {
  return useQuery({
    queryKey: billingPlanQueryKeys.events(id ?? "none", params),
    queryFn: ({ signal }) => {
      if (!id) throw new Error("Billing plan ID is required.");
      return listBillingPlanEvents(id, params, signal);
    },
    enabled: enabled && Boolean(id),
    placeholderData: keepPreviousData,
  });
}

function useBillingPlanMutationSuccess() {
  const queryClient = useQueryClient();
  return async (generation: number) => {
    if (generation !== getSessionGeneration()) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: billingPlanQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all }),
    ]);
  };
}

export function useCreateBillingPlanMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (input: BillingPlanInput) => createBillingPlan(input),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}

export function useUpdateBillingPlanMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({ id, input, ifMatch }: { id: string; input: BillingPlanInput; ifMatch: string }) =>
      updateBillingPlan(id, input, ifMatch),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}

export function useGenerateBillingPlanDraftMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({ id, input, ifMatch }: { id: string; input: BillingPlanGenerateInput; ifMatch: string }) =>
      generateBillingPlanDraft(id, input, ifMatch),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}

export function usePauseBillingPlanMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({ id, input, ifMatch }: { id: string; input: BillingPlanLifecycleInput; ifMatch: string }) =>
      pauseBillingPlan(id, input, ifMatch),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}

export function useResumeBillingPlanMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({ id, input, ifMatch }: { id: string; input: BillingPlanLifecycleInput; ifMatch: string }) =>
      resumeBillingPlan(id, input, ifMatch),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}

export function useRenewBillingPlanMutation() {
  const invalidate = useBillingPlanMutationSuccess();
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({ id, input, ifMatch }: { id: string; input: BillingPlanRenewInput; ifMatch: string }) =>
      renewBillingPlan(id, input, ifMatch),
    onSuccess: async (_response, _variables, generation) => invalidate(generation),
  });
}