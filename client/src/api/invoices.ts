import { z } from "zod";
import type { ApiQueryValue, ApiResponse } from "./types";

import { apiGet, apiRequest } from "./client";
import { ApiError } from "./errors";
import { getSessionGeneration, notifySessionFailure } from "./sessionEvents";
import { env } from "../config/env";

import {
  emailAttemptSchema,
  emailReconcileInputSchema,
  emailSendInputSchema,
  emailSendResultSchema,
  invoiceCancelInputSchema,
  invoiceDetailSchema,
  invoiceDraftInputSchema,
  invoiceIrnInputSchema,
  invoiceListQuerySchema,
  invoicePdfResultSchema,
  invoicePreviewSchema,
  invoiceSummarySchema,
  type EmailReconcileInput,
  type EmailSendInput,
  type InvoiceCancelInput,
  type InvoiceDetail,
  type InvoiceDraftInput,
  type InvoiceIrnInput,
  type InvoiceListParams,
  type InvoiceListResult,
  type InvoicePdfResult,
  type InvoicePreview,
  type InvoiceSummary,
} from "./invoices.schemas";

import { masterIdSchema } from "./masters.schemas";

const INVOICE_BASE = "/invoices";

function assertValidInvoiceId(
  id: string,
  method: "GET" | "PUT" | "POST",
): string {
  if (!masterIdSchema.safeParse(id).success) {
    throw new ApiError("Invalid invoice identifier.", {
      kind: "configuration",
      method,
      code: "INVALID_ENDPOINT",
    });
  }

  return id;
}

function buildListQuery(
  params: InvoiceListParams,
): Record<string, ApiQueryValue> {
  const parsed = invoiceListQuerySchema.parse({
    page: params.page ?? 1,
    limit: params.limit ?? 25,
    search: params.search?.trim() ?? "",
    customerId: params.customerId,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    financialYear: params.financialYear,
    status: params.status,
    paymentStatus: params.paymentStatus,
  });

  return {
    page: parsed.page,
    limit: parsed.limit,
    ...(parsed.search ? { search: parsed.search } : {}),
    ...(parsed.customerId ? { customerId: parsed.customerId } : {}),
    ...(parsed.dateFrom ? { dateFrom: parsed.dateFrom } : {}),
    ...(parsed.dateTo ? { dateTo: parsed.dateTo } : {}),
    ...(parsed.financialYear ? { financialYear: parsed.financialYear } : {}),
    ...(parsed.status ? { status: parsed.status } : {}),
    ...(parsed.paymentStatus ? { paymentStatus: parsed.paymentStatus } : {}),
  };
}

function listResult(
  response: ApiResponse<InvoiceSummary[]>,
): InvoiceListResult {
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

export async function listInvoices(
  params: InvoiceListParams = {},
  signal?: AbortSignal,
): Promise<InvoiceListResult> {
  const response = await apiGet(INVOICE_BASE, invoiceSummarySchema.array(), {
    query: buildListQuery(params),
    signal,
  });

  return listResult(response);
}

export function getInvoice(id: string, signal?: AbortSignal) {
  return apiGet(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "GET")}`,
    invoiceDetailSchema,
    { signal },
  );
}

export function previewInvoice(input: InvoiceDraftInput, signal?: AbortSignal) {
  return apiRequest(INVOICE_BASE + "/preview", invoicePreviewSchema, {
    method: "POST",
    body: input,
    signal,
  });
}

export function createInvoice(input: InvoiceDraftInput, signal?: AbortSignal) {
  return apiRequest(INVOICE_BASE, invoiceDetailSchema, {
    method: "POST",
    body: input,
    signal,
  });
}

export function updateInvoice(
  id: string,
  input: InvoiceDraftInput,
  ifMatch?: string,
  signal?: AbortSignal,
) {
  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "PUT")}`,
    invoiceDetailSchema,
    {
      method: "PUT",
      body: input,
      signal,
      ifMatch,
    },
  );
}

export function issueInvoice(id: string, ifMatch?: string) {
  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/issue`,
    invoiceDetailSchema,
    {
      method: "POST",
      body: {},
      ifMatch,
    },
  );
}

export function attachInvoiceIrn(
  id: string,
  input: InvoiceIrnInput,
  ifMatch?: string,
) {
  const parsed = invoiceIrnInputSchema.parse(input);

  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/irn`,
    invoiceDetailSchema,
    {
      method: "POST",
      body: parsed,
      ifMatch,
    },
  );
}

export function cancelInvoice(
  id: string,
  input: InvoiceCancelInput,
  ifMatch?: string,
) {
  const parsed = invoiceCancelInputSchema.parse(input);

  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/cancel`,
    invoiceDetailSchema,
    {
      method: "POST",
      body: parsed,
      ifMatch,
    },
  );
}

export function generateInvoicePdf(id: string) {
  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/pdf`,
    invoicePdfResultSchema,
    {
      method: "POST",
      body: {},
    },
  );
}

export async function downloadInvoicePdf(
  id: string,
  download = false,
  signal?: AbortSignal,
): Promise<Blob> {
  const validId = assertValidInvoiceId(id, "GET");
  return downloadPrivatePdf(`${INVOICE_BASE}/${validId}/pdf${download ? "?download=1" : ""}`, signal);
}

export async function downloadPrivatePdf(path: string, signal?: AbortSignal): Promise<Blob> {
  if (!/^\/invoices\/\d+(?:\/notes\/\d+)?\/pdf(?:\?download=1)?$/.test(path)) throw new Error("Invalid PDF path");
  const url = `${env.apiBaseUrl}${path}`;
  const generation = getSessionGeneration();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);

  if (signal) {
    signal.addEventListener("abort", () => controller.abort(), { once: true });

    if (signal.aborted) {
      controller.abort();
    }
  }

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/pdf",
      },
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });

    if (!response.ok) {
      let code = "UNKNOWN_ERROR";
      let details: { field: string; message: string }[] = [];

      try {
        const payload = (await response.json()) as unknown;

        if (
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "object" &&
          payload.error !== null &&
          "code" in payload.error &&
          typeof payload.error.code === "string"
        ) {
          code = payload.error.code;

          if (
            "details" in payload.error &&
            Array.isArray(payload.error.details)
          ) {
            details = payload.error.details as {
              field: string;
              message: string;
            }[];
          }
        }
      } catch {
        // Ignore non-JSON responses.
      }

      const error = new ApiError("Unable to complete the request.", {
        kind: "http",
        method: "GET",
        status: response.status,
        code,
        details,
      });

      notifySessionFailure(path, error, generation);

      throw error;
    }

    const contentType = response.headers.get("Content-Type") ?? "";

    if (!/^application\/pdf(?:\s*;|$)/i.test(contentType)) {
      throw new ApiError("The server returned an invalid response.", {
        kind: "invalid-response",
        method: "GET",
        status: response.status,
        code: "INVALID_RESPONSE",
      });
    }

    return await response.blob();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (controller.signal.aborted) {
      throw new ApiError("The request was cancelled.", {
        kind: "cancelled",
        method: "GET",
        code: "REQUEST_CANCELLED",
      });
    }

    throw new ApiError("Unable to connect to the service.", {
      kind: "network",
      method: "GET",
      code: "NETWORK_ERROR",
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

export function getInvoiceEmails(id: string, signal?: AbortSignal) {
  return apiGet(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "GET")}/emails`,
    emailAttemptSchema.array(),
    { signal },
  );
}

export function sendInvoiceEmail(id: string, input: unknown) {
  const parsed = emailSendInputSchema.parse(input);

  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/emails`,
    emailSendResultSchema,
    {
      method: "POST",
      body: parsed,
    },
  );
}

export function reconcileInvoiceEmail(id: string, key: string, input: unknown) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      key,
    )
  ) {
    throw new ApiError("Invalid delivery key.", {
      kind: "configuration",
      method: "POST",
      code: "INVALID_ENDPOINT",
    });
  }

  const parsed = emailReconcileInputSchema.parse(input);

  return apiRequest(
    `${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/emails/${key}/reconcile`,
    emailSendResultSchema,
    {
      method: "POST",
      body: parsed,
    },
  );
}

export function downloadInvoicePdfBinary(
  id: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return downloadInvoicePdf(id, false, signal);
}

export {
  invoiceDraftInputSchema,
  invoiceIrnInputSchema,
  emailSendInputSchema,
  emailReconcileInputSchema,
};

export type {
  InvoiceDetail,
  InvoiceSummary,
  InvoicePreview,
  InvoiceDraftInput,
  InvoiceIrnInput,
  InvoiceCancelInput,
  EmailSendInput,
  EmailReconcileInput,
  InvoicePdfResult,
  InvoiceListParams,
  InvoiceListResult,
};

export const duplicateInvoiceInputSchema = z.strictObject({ invoiceDate: z.iso.date(), dueDate: z.iso.date(), fxRate: z.string().regex(/^\d{1,14}(?:\.\d{1,6})?$/).refine(v => Number(v) > 0).nullable(), fxRateDate: z.iso.date().nullable() }).refine(v => v.dueDate >= v.invoiceDate && ((v.fxRate === null && v.fxRateDate === null) || (v.fxRate !== null && v.fxRateDate !== null && v.fxRateDate <= v.invoiceDate)), "Check invoice, due and exchange-rate dates.");
export function duplicateInvoice(id: string, input: z.infer<typeof duplicateInvoiceInputSchema>) {
  return apiRequest(`${INVOICE_BASE}/${assertValidInvoiceId(id, "POST")}/duplicate`, invoiceDetailSchema, { method: "POST", body: duplicateInvoiceInputSchema.parse(input) });
}
