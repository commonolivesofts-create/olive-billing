import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { invoiceDraftInputSchema } from "../../api/invoices.schemas";
import {
  useCreateInvoiceMutation,
  useInvoiceDetailQuery,
  useInvoiceListQuery,
  useReconcileInvoiceEmailMutation,
  useSendInvoiceEmailMutation,
  useUpdateInvoiceMutation,
} from "../../hooks/useInvoices";
import {
  installFakeServer,
  makeEmail,
  makeInvoice,
  resetStore,
  store,
} from "./testServer";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

const draftInput = invoiceDraftInputSchema.parse({
  customerId: "1",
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
      serviceId: "1",
      description: "Consulting",
      sacCode: "998313",
      unit: "Hour",
      quantity: "2",
      unitRate: "1000",
      discountAmount: "0",
      taxRateId: "1",
    },
  ],
});

beforeEach(() => {
  resetStore();
  installFakeServer();
});

afterEach(() => {
  store.requests = [];
});

describe("Invoice React Query hooks", () => {
  it("lists invoices through the invoice endpoint", async () => {
    store.invoices.set("1", makeInvoice());

    const { result } = renderHook(() => useInvoiceListQuery({ page: 1 }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data?.data[0].id).toBe("1");
    expect(store.requests[0].path).toBe("invoices");
  });

  it("loads one invoice detail", async () => {
    store.invoices.set("1", makeInvoice({ version: 5 }));

    const { result } = renderHook(() => useInvoiceDetailQuery("1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data?.data.version).toBe(5);
    expect(result.current.data?.data.customerName).toBe("Acme Labs");
  });

  it("creates an invoice draft and returns the new record", async () => {
    const { result } = renderHook(() => useCreateInvoiceMutation(), {
      wrapper: createWrapper(),
    });

    const response = await result.current.mutateAsync(draftInput);

    expect(response.data.status).toBe("DRAFT");
    expect(store.invoices.get(response.data.id)?.customerId).toBe("1");

    const request = store.requests.find(
      (item) => item.method === "POST" && item.path === "invoices",
    );
    expect(request).toBeDefined();
    expect(request?.body).toMatchObject({
      customerId: "1",
      currency: "INR",
    });
  });

  it("updates an invoice with a version-qualified If-Match header", async () => {
    store.invoices.set("1", makeInvoice({ version: 3 }));

    const { result } = renderHook(() => useUpdateInvoiceMutation(), {
      wrapper: createWrapper(),
    });

    const response = await result.current.mutateAsync({
      id: "1",
      input: draftInput,
      ifMatch: '"3"',
    });

    expect(response.data.version).toBe(4);

    const request = store.requests.find((item) => item.method === "PUT");
    expect(request?.headers.get("If-Match")).toBe('"3"');
  });

  it("sends and reconciles invoice emails", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "ISSUED",
        invoiceNo: "INV/2026-27/0001",
        paymentStatus: "UNPAID",
      }),
    );
    store.emails.set("1", [makeEmail({ status: "UNKNOWN" })]);

    const { result: sendResult } = renderHook(
      () => useSendInvoiceEmailMutation(),
      { wrapper: createWrapper() },
    );

    const sent = await sendResult.current.mutateAsync({
      id: "1",
      input: {
        deliveryKey: "22222222-2222-4333-8444-555555555555",
        to: "customer@example.com",
        cc: [],
        subject: "Invoice",
        message: "Attached.",
      },
    });

    expect(sent.data.status).toBe("SENT");

    const { result: reconcileResult } = renderHook(
      () => useReconcileInvoiceEmailMutation(),
      { wrapper: createWrapper() },
    );

    const reconciled = await reconcileResult.current.mutateAsync({
      id: "1",
      key: "11111111-2222-4333-8444-555555555555",
      input: {
        status: "FAILED",
        reason: "SMTP provider confirmed rejection.",
      },
    });

    expect(reconciled.data.status).toBe("FAILED");
  });
});
