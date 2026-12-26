import { vi } from "vitest";

import type {
  EmailAttempt,
  InvoiceDetail,
  InvoicePreview,
  InvoiceSummary,
} from "../../api/invoices.schemas";
import type { Customer, Service, TaxRate } from "../../api/masters.schemas";
import type { BankAccount } from "../../api/settings.schemas";

export const requestId = "00000000-0000-4000-8000-000000000501";

export interface RecordedRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Headers;
}

export const store = {
  customers: [] as Customer[],
  services: [] as Service[],
  taxRates: [] as TaxRate[],
  banks: [] as BankAccount[],
  invoices: new Map<string, InvoiceDetail>(),
  emails: new Map<string, EmailAttempt[]>(),
  nextId: 1,
  requests: [] as RecordedRequest[],
};

export function resetStore() {
  store.customers = [makeCustomer()];
  store.services = [makeService()];
  store.taxRates = [makeTaxRate()];
  store.banks = [makeBank()];
  store.invoices = new Map<string, InvoiceDetail>();
  store.emails = new Map<string, EmailAttempt[]>();
  store.nextId = 1;
  store.requests = [];
}

export function makeCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: "1",
    customerCode: "CUS-11111111-2222-3333-4444-555555555555",
    name: "Acme Labs",
    contact: null,
    email: null,
    phone: null,
    address: "Pune",
    country: "IN",
    state: "Maharashtra",
    pin: null,
    gstin: null,
    gstType: "UNREGISTERED",
    currency: "INR",
    dueDays: 30,
    active: true,
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
    ...overrides,
  };
}

export function makeService(overrides: Partial<Service> = {}): Service {
  return {
    id: "1",
    code: "SVC-1",
    name: "Consulting",
    description: "Consulting services",
    category: "CONSULTING",
    sac: "998313",
    unit: "Hour",
    rate: "1000.000000",
    currency: "INR",
    taxRateId: "1",
    active: true,
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
    ...overrides,
  };
}

export function makeTaxRate(overrides: Partial<TaxRate> = {}): TaxRate {
  return {
    id: "1",
    name: "GST 18",
    treatment: "TAXABLE",
    gstPercent: "18.000000",
    effectiveFrom: "2026-04-01",
    effectiveTo: null,
    active: true,
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
    ...overrides,
  };
}

export function makeBank(overrides: Partial<BankAccount> = {}): BankAccount {
  return {
    id: "1",
    bankName: "Test Bank",
    accountHolder: "Olive Software",
    accountNumber: "000000123",
    ifsc: "ABCD0123456",
    swift: null,
    branch: "Pune",
    upiId: null,
    isDefault: true,
    ...overrides,
  };
}

export function makeTotals() {
  return {
    subtotal: "2000.00",
    discountTotal: "0.00",
    taxableTotal: "2000.00",
    cgstTotal: "180.00",
    sgstUtgstTotal: "180.00",
    igstTotal: "0.00",
    roundOff: "0.00",
    grandTotal: "2360.00",
    totalInr: "2360.00",
  };
}

export function makeInvoice(
  overrides: Partial<InvoiceDetail> = {},
): InvoiceDetail {
  return {
  id: "1",
  billingPlanId: null,
  sourceInvoiceId: null,
  version: 3,
    status: "DRAFT",
    invoiceNo: null,
    financialYear: "2026-27",
    customerId: "1",
    customerName: "Acme Labs",
    documentType: "ONE_TIME",
    invoiceDate: "2026-12-23",
    dueDate: "2027-01-23",
    poReference: null,
    periodStart: null,
    periodEnd: null,
    currency: "INR",
    fxRate: null,
    fxRateDate: null,
    placeOfSupply: "Maharashtra",
    taxTreatment: "DOMESTIC",
    bankAccountId: "1",
    notes: null,
    terms: null,
    lines: [
      {
        id: "10",
        lineNo: 1,
        serviceId: "1",
        taxRateId: "1",
        description: "Consulting services",
        sacCode: "998313",
        unit: "Hour",
        quantity: "2.000000",
        unitRate: "1000.000000",
        discountAmount: "0.000000",
        gstRate: "18.000000",
        subtotal: "2000.00",
        taxableAmount: "2000.00",
        cgstAmount: "180.00",
        sgstUtgstAmount: "180.00",
        igstAmount: "0.00",
        lineTotal: "2360.00",
      },
    ],
    totals: makeTotals(),
    snapshot: { tax: { irnApplicability: "PENDING_CONFIRMATION" } },
    irn: null,
    issuedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    cancellationReference: null,
    creditTotal: "0.00",
debitTotal: "0.00",
receivedTotal: "0.00",
tdsTotal: "0.00",
balance: null,
paymentStatus: "NOT_APPLICABLE",
overdue: false,
createdAt: "2026-12-23T00:00:00.000Z",
    updatedAt: "2026-12-23T00:00:00.000Z",
    ...overrides,
  };
}

export function makeSummary(
  overrides: Partial<InvoiceSummary> = {},
): InvoiceSummary {
  return {
  id: "1",
  billingPlanId: null,
  sourceInvoiceId: null,
  version: 3,
    invoiceNo: null,
    invoiceDate: "2026-12-23",
    dueDate: "2027-01-23",
    financialYear: "2026-27",
    status: "DRAFT",
    currency: "INR",
    customerId: "1",
    customerName: "Acme Labs",
    totals: makeTotals(),
creditTotal: "0.00",
debitTotal: "0.00",
receivedTotal: "0.00",
tdsTotal: "0.00",
balance: null,
paymentStatus: "NOT_APPLICABLE",
overdue: false,
...overrides,
  };
}

export function makeEmail(overrides: Partial<EmailAttempt> = {}): EmailAttempt {
  return {
    id: "1",
    deliveryKey: "11111111-2222-4333-8444-555555555555",
    to: "customer@example.com",
    cc: [],
    subject: "Invoice",
    status: "UNKNOWN",
    createdAt: "2026-12-23 10:00:00",
    sentAt: null,
    errorMessage: null,
    providerMessageId: null,
    ...overrides,
  };
}

export function makePreview(): InvoicePreview {
  return {
    financialYear: "2026-27",
    lines: [
      {
        serviceId: "1",
        taxRateId: "1",
        description: "Consulting services",
        sacCode: "998313",
        unit: "Hour",
        quantity: "2.000000",
        unitRate: "1000.000000",
        discountAmount: "0.000000",
        gstRate: "18.000000",
        subtotal: "2000.00",
        taxableAmount: "2000.00",
        cgstAmount: "180.00",
        sgstUtgstAmount: "180.00",
        igstAmount: "0.00",
        lineTotal: "2360.00",
      },
    ],
    totals: makeTotals(),
  };
}

export function jsonResponse(
  status: number,
  data: unknown,
  options: {
    meta?: unknown;
    headers?: Record<string, string>;
  } = {},
) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
    ...options.headers,
  });

  return new Response(
    JSON.stringify({
      success: status >= 200 && status < 300,
      message: status >= 200 && status < 300 ? "Success" : "Request failed",
      data,
      requestId,
      ...(options.meta ? { meta: options.meta } : {}),
    }),
    { status, headers },
  );
}

export function errorResponse(
  status: number,
  code: string,
  details: Array<{ field: string; message: string }> = [],
) {
  return new Response(
    JSON.stringify({
      success: false,
      message: "Request failed",
      data: null,
      error: { code, details },
      requestId,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
      },
    },
  );
}

function paginationMeta(page: number, limit: number, totalRecords: number) {
  const totalPages = Math.ceil(totalRecords / limit) || 0;

  return {
    pagination: {
      page,
      limit,
      totalRecords,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
    },
  };
}

export type ServerOverrides = {
  onRequest?: (request: RecordedRequest) => Response | undefined;
};

export function installFakeServer(overrides: ServerOverrides = {}) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const path = url.pathname.replace(/^\/api\/v1\/?/, "");
      const segments = path.split("/").filter(Boolean);
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = new Headers(init?.headers as HeadersInit | undefined);
      const rawBody = init?.body;
      const body =
        typeof rawBody === "string" && rawBody !== ""
          ? (JSON.parse(rawBody) as unknown)
          : undefined;

      const recorded: RecordedRequest = {
        method,
        path,
        query: url.searchParams,
        body,
        headers,
      };

      store.requests.push(recorded);

      const override = overrides.onRequest?.(recorded);
      if (override) {
        return override;
      }

      if (segments[0] === "masters") {
        const kind = segments[1];
        const rows =
          kind === "customers"
            ? store.customers
            : kind === "services"
              ? store.services
              : kind === "tax-rates"
                ? store.taxRates
                : [];

        if (method === "GET" && segments.length === 2) {
          return jsonResponse(200, rows, {
            meta: paginationMeta(1, 100, rows.length),
          });
        }

        return errorResponse(404, "NOT_FOUND");
      }

      if (segments[0] === "settings" && segments[1] === "banks") {
        if (method === "GET") {
          return jsonResponse(200, { banks: store.banks });
        }

        return errorResponse(404, "NOT_FOUND");
      }

      if (segments[0] !== "invoices") {
        return errorResponse(404, "NOT_FOUND");
      }

      const rest = segments.slice(1);

      if (rest.length === 0 && method === "GET") {
        const page = Number(url.searchParams.get("page") ?? "1");
        const limit = Number(url.searchParams.get("limit") ?? "25");
        const status = url.searchParams.get("status");
        const search = (url.searchParams.get("search") ?? "").toLowerCase();

        let rows: InvoiceSummary[] = Array.from(store.invoices.values()).map(
          (invoice) =>
            makeSummary({
              id: invoice.id,
              version: invoice.version,
              invoiceNo: invoice.invoiceNo,
              invoiceDate: invoice.invoiceDate,
              dueDate: invoice.dueDate,
              financialYear: invoice.financialYear,
              status: invoice.status,
              currency: invoice.currency,
              customerId: invoice.customerId,
              customerName: invoice.customerName,
              totals: invoice.totals,
              paymentStatus: invoice.paymentStatus,
            }),
        );

        if (status) {
          rows = rows.filter((row) => row.status === status);
        }

        if (search) {
          rows = rows.filter((row) =>
            `${row.invoiceNo ?? ""} ${row.customerName}`
              .toLowerCase()
              .includes(search),
          );
        }

        const start = (page - 1) * limit;

        return jsonResponse(200, rows.slice(start, start + limit), {
          meta: paginationMeta(page, limit, rows.length),
        });
      }

      if (rest.length === 1 && rest[0] === "preview" && method === "POST") {
        return jsonResponse(200, makePreview());
      }

      if (rest.length === 0 && method === "POST") {
        const id = String(store.nextId++);
        const input = body as Partial<InvoiceDetail> & {
          lines?: Array<Record<string, unknown>>;
        };

        const invoice = makeInvoice({
          id,
          version: 1,
          status: "DRAFT",
          invoiceNo: null,
          customerId: input.customerId ?? "1",
          documentType: input.documentType ?? "ONE_TIME",
          invoiceDate: input.invoiceDate ?? "2026-12-23",
          dueDate: input.dueDate ?? "2027-01-23",
          poReference: input.poReference ?? null,
          periodStart: input.periodStart ?? null,
          periodEnd: input.periodEnd ?? null,
          currency: input.currency ?? "INR",
          fxRate: input.fxRate ?? null,
          fxRateDate: input.fxRateDate ?? null,
          placeOfSupply: input.placeOfSupply ?? null,
          taxTreatment: input.taxTreatment ?? "DOMESTIC",
          bankAccountId: input.bankAccountId ?? null,
          notes: input.notes ?? null,
          terms: input.terms ?? null,
          snapshot: null,
          paymentStatus: "NOT_APPLICABLE",
        });

        store.invoices.set(id, invoice);

        return jsonResponse(201, invoice, {
          headers: { ETag: '"1"' },
        });
      }

      if (rest.length === 1 && method === "GET") {
        const invoice = store.invoices.get(rest[0]);
        if (!invoice) return errorResponse(404, "NOT_FOUND");
        return jsonResponse(200, invoice, {
          headers: { ETag: `"${invoice.version}"` },
        });
      }

      if (rest.length === 1 && method === "PUT") {
        const invoice = store.invoices.get(rest[0]);
        if (!invoice) return errorResponse(404, "NOT_FOUND");

        const ifMatch = headers.get("If-Match");
        if (ifMatch !== `"${invoice.version}"`) {
          return errorResponse(412, "VERSION_CONFLICT");
        }

        const input = body as Partial<InvoiceDetail>;
        const updated: InvoiceDetail = {
          ...invoice,
          ...input,
          id: invoice.id,
          version: invoice.version + 1,
          status: invoice.status,
          lines: invoice.lines,
          totals: invoice.totals,
        };

        store.invoices.set(invoice.id, updated);

        return jsonResponse(200, updated, {
          headers: { ETag: `"${updated.version}"` },
        });
      }

      const id = rest[0];
      const invoice = store.invoices.get(id);
      if (!invoice) return errorResponse(404, "NOT_FOUND");

      if (rest[1] === "issue" && method === "POST") {
        const updated: InvoiceDetail = {
          ...invoice,
          status: "ISSUED",
          invoiceNo: "INV/2026-27/0001",
          version: invoice.version + 1,
          issuedAt: "2026-12-23T10:00:00.000Z",
          paymentStatus: "UNPAID",
        };
        store.invoices.set(id, updated);
        return jsonResponse(200, updated, {
          headers: { ETag: `"${updated.version}"` },
        });
      }

      if (rest[1] === "irn" && method === "POST") {
        const input = body as {
          irn: string;
          ackNo: string;
          ackAt: string;
          signedQr: string;
          signedResponse: string;
        };
        const updated: InvoiceDetail = {
          ...invoice,
          status: "ISSUED",
          version: invoice.version + 1,
          issuedAt: "2026-12-23T10:00:00.000Z",
          paymentStatus: "UNPAID",
          irn: {
            irn: input.irn,
            ack_no: input.ackNo,
            ack_at: input.ackAt.slice(0, 19).replace("T", " "),
            verified_at: "2026-12-23 10:00:01",
            cancellation_reference: null,
          },
        };
        store.invoices.set(id, updated);
        return jsonResponse(200, updated, {
          headers: { ETag: `"${updated.version}"` },
        });
      }

      if (rest[1] === "cancel" && method === "POST") {
        const input = body as {
          reason: string;
          cancellationReference: string | null;
        };
        const updated: InvoiceDetail = {
          ...invoice,
          status: "CANCELLED",
          version: invoice.version + 1,
          cancelledAt: "2026-12-23T11:00:00.000Z",
          cancellationReason: input.reason,
          cancellationReference: input.cancellationReference,
        };
        store.invoices.set(id, updated);
        return jsonResponse(200, updated, {
          headers: { ETag: `"${updated.version}"` },
        });
      }

      if (rest[1] === "pdf" && rest.length === 2 && method === "POST") {
        return jsonResponse(200, {
          id: invoice.id,
          sha256: "a".repeat(64),
          url: `/api/v1/invoices/${id}/pdf`,
        });
      }

      if (rest[1] === "pdf" && rest.length === 2 && method === "GET") {
        return new Response(new Uint8Array([37, 80, 68, 70]), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "X-Request-Id": requestId,
          },
        });
      }

      if (rest[1] === "emails" && rest.length === 2 && method === "GET") {
        return jsonResponse(200, store.emails.get(id) ?? []);
      }

      if (rest[1] === "emails" && rest.length === 2 && method === "POST") {
        const input = body as {
          deliveryKey: string;
          to: string;
          cc: string[];
          subject: string;
        };
        const attempt = makeEmail({
          id: String(store.nextId++),
          deliveryKey: input.deliveryKey,
          to: input.to,
          cc: input.cc,
          subject: input.subject,
          status: "SENT",
          sentAt: "2026-12-23 10:00:01",
        });
        const existing = store.emails.get(id) ?? [];
        store.emails.set(id, [attempt, ...existing]);
        return jsonResponse(200, {
          deliveryKey: attempt.deliveryKey,
          status: "SENT",
        });
      }

      if (
        rest[1] === "emails" &&
        rest[3] === "reconcile" &&
        method === "POST"
      ) {
        const key = rest[2];
        const input = body as { status: "SENT" | "FAILED" };
        const existing = store.emails.get(id) ?? [];
        store.emails.set(
          id,
          existing.map((attempt) =>
            attempt.deliveryKey === key
              ? { ...attempt, status: input.status }
              : attempt,
          ),
        );
        return jsonResponse(200, { deliveryKey: key, status: input.status });
      }

      return errorResponse(404, "NOT_FOUND");
    },
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}
