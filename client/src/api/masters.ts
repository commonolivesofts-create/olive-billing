import type { ApiPagination, ApiQueryValue, ApiResponse } from "./types";

import { apiGet, apiRequest } from "./client";
import { ApiError } from "./errors";
import {
  customerSchema,
  masterIdSchema,
  masterListQuerySchema,
  masterStatusInputSchema,
  serviceSchema,
  taxRateSchema,
  type Customer,
  type CustomerInput,
  type MasterListParams,
  type MasterStatusInput,
  type Service,
  type ServiceInput,
  type TaxRate,
  type TaxRateInput,
} from "./masters.schemas";

const MASTER_BASES = {
  customers: "/masters/customers",
  services: "/masters/services",
  "tax-rates": "/masters/tax-rates",
} as const;

export interface MasterListResult<T> {
  data: T[];
  pagination: ApiPagination;
}

function assertValidMasterId(
  id: string,
  method: "GET" | "PUT" | "PATCH",
): string {
  if (!masterIdSchema.safeParse(id).success) {
    throw new ApiError("Invalid master record identifier.", {
      kind: "configuration",
      method,
      code: "INVALID_ENDPOINT",
    });
  }

  return id;
}

function buildListQuery(
  params: MasterListParams,
): Record<string, ApiQueryValue> {
  const parsed = masterListQuerySchema.parse({
    page: params.page ?? 1,
    limit: params.limit ?? 25,
    search: params.search ?? "",
    status: params.status ?? "active",
    sortBy: params.sortBy ?? "name",
    sortOrder: params.sortOrder ?? "asc",
  });

  return {
    page: parsed.page,
    limit: parsed.limit,
    ...(parsed.search ? { search: parsed.search } : {}),
    status: parsed.status,
    sortBy: parsed.sortBy,
    sortOrder: parsed.sortOrder,
  };
}

function listResult<T>(response: ApiResponse<T[]>): MasterListResult<T> {
  const pagination = response.meta?.pagination;

  if (!pagination) {
    throw new ApiError("The server returned invalid pagination.", {
      kind: "invalid-response",
      method: "GET",
      status: response.status,
      requestId: response.requestId,
      code: "INVALID_RESPONSE",
    });
  }

  return {
    data: response.data,
    pagination,
  };
}

function statusBody(active: boolean): MasterStatusInput {
  return masterStatusInputSchema.parse({ active });
}

export async function listCustomers(
  params: MasterListParams = {},
  signal?: AbortSignal,
): Promise<MasterListResult<Customer>> {
  const response = await apiGet(
    MASTER_BASES.customers,
    customerSchema.array(),
    {
      query: buildListQuery(params),
      signal,
    },
  );

  return listResult(response);
}

export function getCustomer(id: string, signal?: AbortSignal) {
  return apiGet(
    `${MASTER_BASES.customers}/${assertValidMasterId(id, "GET")}`,
    customerSchema,
    { signal },
  );
}

export function createCustomer(input: CustomerInput, signal?: AbortSignal) {
  return apiRequest(MASTER_BASES.customers, customerSchema, {
    method: "POST",
    body: input,
    signal,
  });
}

export function updateCustomer(
  id: string,
  input: CustomerInput,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES.customers}/${assertValidMasterId(id, "PUT")}`,
    customerSchema,
    {
      method: "PUT",
      body: input,
      signal,
    },
  );
}

export function updateCustomerStatus(
  id: string,
  active: boolean,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES.customers}/${assertValidMasterId(id, "PATCH")}/status`,
    customerSchema,
    {
      method: "PATCH",
      body: statusBody(active),
      signal,
    },
  );
}

export async function listServices(
  params: MasterListParams = {},
  signal?: AbortSignal,
): Promise<MasterListResult<Service>> {
  const response = await apiGet(MASTER_BASES.services, serviceSchema.array(), {
    query: buildListQuery(params),
    signal,
  });

  return listResult(response);
}

export function getService(id: string, signal?: AbortSignal) {
  return apiGet(
    `${MASTER_BASES.services}/${assertValidMasterId(id, "GET")}`,
    serviceSchema,
    { signal },
  );
}

export function createService(input: ServiceInput, signal?: AbortSignal) {
  return apiRequest(MASTER_BASES.services, serviceSchema, {
    method: "POST",
    body: input,
    signal,
  });
}

export function updateService(
  id: string,
  input: ServiceInput,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES.services}/${assertValidMasterId(id, "PUT")}`,
    serviceSchema,
    {
      method: "PUT",
      body: input,
      signal,
    },
  );
}

export function updateServiceStatus(
  id: string,
  active: boolean,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES.services}/${assertValidMasterId(id, "PATCH")}/status`,
    serviceSchema,
    {
      method: "PATCH",
      body: statusBody(active),
      signal,
    },
  );
}

export async function listTaxRates(
  params: MasterListParams = {},
  signal?: AbortSignal,
): Promise<MasterListResult<TaxRate>> {
  const response = await apiGet(
    MASTER_BASES["tax-rates"],
    taxRateSchema.array(),
    {
      query: buildListQuery(params),
      signal,
    },
  );

  return listResult(response);
}

export function getTaxRate(id: string, signal?: AbortSignal) {
  return apiGet(
    `${MASTER_BASES["tax-rates"]}/${assertValidMasterId(id, "GET")}`,
    taxRateSchema,
    { signal },
  );
}

export function createTaxRate(input: TaxRateInput, signal?: AbortSignal) {
  return apiRequest(MASTER_BASES["tax-rates"], taxRateSchema, {
    method: "POST",
    body: input,
    signal,
  });
}

export function updateTaxRate(
  id: string,
  input: TaxRateInput,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES["tax-rates"]}/${assertValidMasterId(id, "PUT")}`,
    taxRateSchema,
    {
      method: "PUT",
      body: input,
      signal,
    },
  );
}

export function updateTaxRateStatus(
  id: string,
  active: boolean,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${MASTER_BASES["tax-rates"]}/${assertValidMasterId(id, "PATCH")}/status`,
    taxRateSchema,
    {
      method: "PATCH",
      body: statusBody(active),
      signal,
    },
  );
}
