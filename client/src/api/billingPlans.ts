import { apiGet, apiRequest } from "./client";
import { ApiError } from "./errors";
import { masterIdSchema } from "./masters.schemas";
import type { ApiQueryValue, ApiResponse } from "./types";
import {
  billingPlanCycleQuerySchema,
  billingPlanCycleSchema,
  billingPlanDetailSchema,
  billingPlanEventQuerySchema,
  billingPlanGenerateInputSchema,
  billingPlanInputSchema,
  billingPlanLifecycleInputSchema,
  billingPlanListQuerySchema,
  billingPlanPagedCyclesSchema,
  billingPlanPagedEventsSchema,
  billingPlanPagedSummariesSchema,
  billingPlanProjectionQuerySchema,
  billingPlanProjectionSchema,
  billingPlanRenewInputSchema,
  billingPlanSummarySchema,
  type BillingPlanCycleQuery,
  type BillingPlanEventQuery,
  type BillingPlanGenerateInput,
  type BillingPlanInput,
  type BillingPlanLifecycleInput,
  type BillingPlanListQuery,
  type BillingPlanProjectionQuery,
  type BillingPlanRenewInput,
} from "./billingPlans.schemas";

const BASE = "/billing-plans";

function validId(value: string, method: "GET" | "POST" | "PUT") {
  if (!masterIdSchema.safeParse(value).success) {
    throw new ApiError("Invalid billing plan identifier.", {
      kind: "configuration", method, code: "INVALID_ENDPOINT",
    });
  }
  return value;
}

function requiredEtag(etag: string) {
  if (!/^"[1-9]\d*"$/.test(etag)) {
    throw new ApiError("Refresh the billing plan to obtain a valid version ETag.", {
      kind: "configuration", method: "PUT", code: "INVALID_REQUEST",
    });
  }
  return etag;
}

function queryValues(value: Record<string, unknown>): Record<string, ApiQueryValue> {
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, ApiQueryValue] =>
      entry[1] === null || ["string", "number", "boolean", "undefined"].includes(typeof entry[1]),
    ),
  );
}

function paged<T>(response: ApiResponse<T[]>) {
  if (!response.meta?.pagination) {
    throw new ApiError("The server returned invalid billing plan pagination.", {
      kind: "invalid-response", method: "GET", status: response.status,
      requestId: response.requestId, code: "INVALID_RESPONSE",
    });
  }
  return { data: response.data, pagination: response.meta.pagination };
}

export async function listBillingPlans(params: BillingPlanListQuery = {}, signal?: AbortSignal) {
  const query = billingPlanListQuerySchema.parse(params);
  return paged(await apiGet(BASE, billingPlanPagedSummariesSchema, { query: queryValues(query), signal }));
}

export function getBillingPlan(planId: string, signal?: AbortSignal) {
  return apiGet(`${BASE}/${validId(planId, "GET")}`, billingPlanDetailSchema, { signal });
}

export function createBillingPlan(input: BillingPlanInput, signal?: AbortSignal) {
  return apiRequest(BASE, billingPlanDetailSchema, {
    method: "POST", body: billingPlanInputSchema.parse(input), signal,
  });
}

export function updateBillingPlan(planId: string, input: BillingPlanInput, etag: string, signal?: AbortSignal) {
  return apiRequest(`${BASE}/${validId(planId, "PUT")}`, billingPlanDetailSchema, {
    method: "PUT", body: billingPlanInputSchema.parse(input), ifMatch: requiredEtag(etag), signal,
  });
}

export async function listUpcomingBillingPlans(params: BillingPlanListQuery = {}, signal?: AbortSignal) {
  const query = billingPlanListQuerySchema.parse(params);
  return paged(await apiGet(`${BASE}/upcoming`, billingPlanPagedSummariesSchema, {
    query: queryValues(query), signal,
  }));
}

export function getBillingPlanSchedule(planId: string, params: BillingPlanProjectionQuery = {}, signal?: AbortSignal) {
  const query = billingPlanProjectionQuerySchema.parse(params);
  return apiGet(`${BASE}/${validId(planId, "GET")}/schedule`, billingPlanProjectionSchema, {
    query: queryValues(query), signal,
  });
}

export async function listBillingPlanCycles(planId: string, params: BillingPlanCycleQuery = {}, signal?: AbortSignal) {
  const query = billingPlanCycleQuerySchema.parse(params);
  return paged(await apiGet(`${BASE}/${validId(planId, "GET")}/cycles`, billingPlanPagedCyclesSchema, {
    query: queryValues(query), signal,
  }));
}

export async function listBillingPlanEvents(planId: string, params: BillingPlanEventQuery = {}, signal?: AbortSignal) {
  const query = billingPlanEventQuerySchema.parse(params);
  return paged(await apiGet(`${BASE}/${validId(planId, "GET")}/events`, billingPlanPagedEventsSchema, {
    query: queryValues(query), signal,
  }));
}

export function generateBillingPlanDraft(planId: string, input: BillingPlanGenerateInput, etag: string) {
  return apiRequest(`${BASE}/${validId(planId, "POST")}/generate`, billingPlanCycleSchema, {
    method: "POST", body: billingPlanGenerateInputSchema.parse(input), ifMatch: requiredEtag(etag),
  });
}

export function pauseBillingPlan(planId: string, input: BillingPlanLifecycleInput, etag: string) {
  return apiRequest(`${BASE}/${validId(planId, "POST")}/pause`, billingPlanDetailSchema, {
    method: "POST", body: billingPlanLifecycleInputSchema.parse(input), ifMatch: requiredEtag(etag),
  });
}

export function resumeBillingPlan(planId: string, input: BillingPlanLifecycleInput, etag: string) {
  return apiRequest(`${BASE}/${validId(planId, "POST")}/resume`, billingPlanDetailSchema, {
    method: "POST", body: billingPlanLifecycleInputSchema.parse(input), ifMatch: requiredEtag(etag),
  });
}

export function renewBillingPlan(planId: string, input: BillingPlanRenewInput, etag: string) {
  return apiRequest(`${BASE}/${validId(planId, "POST")}/renew`, billingPlanDetailSchema, {
    method: "POST", body: billingPlanRenewInputSchema.parse(input), ifMatch: requiredEtag(etag),
  });
}

// Do not automatically retry any billing-plan mutation. TanStack Query hooks must use retry: false.
export { billingPlanSummarySchema };
