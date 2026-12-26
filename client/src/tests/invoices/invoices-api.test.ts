import { afterEach, describe, expect, it, vi } from "vitest";

import { clearCsrfToken, setCsrfToken } from "../../api/csrf";
import {
  attachInvoiceIrn,
  cancelInvoice,
  createInvoice,
  downloadInvoicePdf,
  generateInvoicePdf,
  getInvoice,
  getInvoiceEmails,
  issueInvoice,
  listInvoices,
  previewInvoice,
  reconcileInvoiceEmail,
  sendInvoiceEmail,
  updateInvoice,
} from "../../api/invoices";
import {
  INVOICE_STATUSES,
  emailReconcileInputSchema,
  emailSendInputSchema,
  invoiceCancelInputSchema,
  invoiceDetailSchema,
  invoiceDraftInputSchema,
  invoiceIrnInputSchema,
  invoiceListQuerySchema,
} from "../../api/invoices.schemas";
import {
  jsonResponse,
  makeEmail,
  makeInvoice,
  makePreview,
  makeSummary,
  requestId,
} from "./testServer";

const csrfToken = "csrf-fixture-token";

function mockFetchResponse(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  clearCsrfToken();
  vi.unstubAllGlobals();
});

describe("Invoice API service", () => {
  it("lists invoices with query parameters and pagination", async () => {
    const summary = makeSummary();
    const fetchMock = mockFetchResponse(
      jsonResponse(200, [summary], {
        meta: {
          pagination: {
            page: 2,
            limit: 10,
            totalRecords: 12,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true,
          },
        },
      }),
    );

    const result = await listInvoices({
      page: 2,
      limit: 10,
      search: "acme",
      status: "PENDING_IRN",
    });

    expect(result.data).toEqual([summary]);
    expect(result.pagination.totalRecords).toBe(12);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "/api/v1/invoices?page=2&limit=10&search=acme&status=PENDING_IRN",
    );
  });

  it("reads an invoice detail and exposes the response status", async () => {
    mockFetchResponse(jsonResponse(200, makeInvoice()));

    const response = await getInvoice("1");

    expect(response.data.id).toBe("1");
    expect(response.status).toBe(200);
    expect(response.requestId).toBe(requestId);
  });

  it("rejects an unsafe invoice identifier", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(() => getInvoice("../bad")).toThrow(/Invalid invoice identifier/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("previews an invoice and accepts backend preview amounts", async () => {
    const fetchMock = mockFetchResponse(jsonResponse(200, makePreview()));
    setCsrfToken(csrfToken);

    const input = invoiceDraftInputSchema.parse({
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
      placeOfSupply: null,
      taxTreatment: "DOMESTIC",
      bankAccountId: null,
      notes: null,
      terms: null,
      lines: [],
    });

    const response = await previewInvoice(input);

    expect(response.data.totals.grandTotal).toBe("2360.00");

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices/preview");
    expect(options.method).toBe("POST");
    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe(csrfToken);
  });

  it("creates a draft and sends the CSRF token", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(201, makeInvoice({ id: "2", version: 1 })),
    );
    setCsrfToken(csrfToken);

    const input = invoiceDraftInputSchema.parse({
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
      placeOfSupply: null,
      taxTreatment: "DOMESTIC",
      bankAccountId: null,
      notes: null,
      terms: null,
      lines: [],
    });

    const response = await createInvoice(input);

    expect(response.data.id).toBe("2");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices");
    expect(options.method).toBe("POST");
  });

  it("updates an invoice with If-Match", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(200, makeInvoice({ version: 4 })),
    );
    setCsrfToken(csrfToken);

    const input = invoiceDraftInputSchema.parse({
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
      placeOfSupply: null,
      taxTreatment: "DOMESTIC",
      bankAccountId: null,
      notes: null,
      terms: null,
      lines: [],
    });

    await updateInvoice("1", input, '"3"');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices/1");
    expect(options.method).toBe("PUT");
    expect(new Headers(options.headers).get("If-Match")).toBe('"3"');
  });

  it("issues an invoice with an empty body and If-Match", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(200, makeInvoice({ status: "ISSUED" })),
    );
    setCsrfToken(csrfToken);

    await issueInvoice("1", '"3"');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices/1/issue");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body as string)).toEqual({});
    expect(new Headers(options.headers).get("If-Match")).toBe('"3"');
  });

  it("attaches an IRN and rejects an unverified payload before the request", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(200, makeInvoice({ status: "ISSUED" })),
    );

    expect(() =>
      attachInvoiceIrn("1", {
        irn: "a".repeat(64),
        ackNo: "123",
        ackAt: "2026-12-23T10:00:00.000Z",
        signedQr: "signed-qr",
        signedResponse: "signed-response",
        verifiedAgainstApprovedIrp: false,
      } as unknown as Parameters<typeof attachInvoiceIrn>[1]),
    ).toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("attaches an IRN through the API when verified", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(200, makeInvoice({ status: "ISSUED" })),
    );
    setCsrfToken(csrfToken);

    await attachInvoiceIrn("1", {
      irn: "a".repeat(64),
      ackNo: "123",
      ackAt: "2026-12-23T10:00:00.000Z",
      signedQr: "signed-qr",
      signedResponse: "signed-response",
      verifiedAgainstApprovedIrp: true,
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices/1/irn");
  });

  it("cancels an invoice with a reason", async () => {
    const fetchMock = mockFetchResponse(
      jsonResponse(200, makeInvoice({ status: "CANCELLED" })),
    );
    setCsrfToken(csrfToken);

    const parsed = invoiceCancelInputSchema.parse({
      reason: "Customer requested cancellation",
      cancellationReference: null,
    });

    await cancelInvoice("1", parsed);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/invoices/1/cancel");
    expect(JSON.parse(options.body as string)).toEqual({
      reason: "Customer requested cancellation",
      cancellationReference: null,
    });
  });

  it("generates and downloads a PDF", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          id: "1",
          sha256: "a".repeat(64),
          url: "/api/v1/invoices/1/pdf",
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([37, 80, 68, 70]), {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        }),
      );

    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken(csrfToken);

    const generated = await generateInvoicePdf("1");
    expect(generated.data.sha256).toBe("a".repeat(64));

    const blob = await downloadInvoicePdf("1", true);
    expect(blob).toBeInstanceOf(Blob);
    expect(fetchMock.mock.calls[1][0]).toBe(
      "/api/v1/invoices/1/pdf?download=1",
    );
  });

  it("rejects a PDF download with a wrong content type", async () => {
    mockFetchResponse(
      new Response("<html>not a pdf</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );

    await expect(downloadInvoicePdf("1")).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("returns email history and validates email inputs", async () => {
    mockFetchResponse(jsonResponse(200, [makeEmail()]));

    const response = await getInvoiceEmails("1");
    expect(response.data[0].status).toBe("UNKNOWN");

    expect(
      emailSendInputSchema.safeParse({
        deliveryKey: "11111111-2222-4333-8444-555555555555",
        to: "customer@example.com",
        subject: "Bad\nsubject",
        message: "",
      }).success,
    ).toBe(false);

    expect(
      emailReconcileInputSchema.safeParse({
        status: "SENT",
        reason: "too short",
      }).success,
    ).toBe(false);
  });

  it("sends and reconciles an invoice email", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          deliveryKey: "11111111-2222-4333-8444-555555555555",
          status: "SENT",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          deliveryKey: "11111111-2222-4333-8444-555555555555",
          status: "FAILED",
        }),
      );

    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken(csrfToken);

    await sendInvoiceEmail("1", {
      deliveryKey: "11111111-2222-4333-8444-555555555555",
      to: "customer@example.com",
      cc: [],
      subject: "Invoice INV/2026-27/0001",
      message: "Please find attached.",
    });

    await reconcileInvoiceEmail("1", "11111111-2222-4333-8444-555555555555", {
      status: "FAILED",
      reason: "SMTP provider confirmed rejection.",
    });

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/invoices/1/emails");
    expect(fetchMock.mock.calls[1][0]).toBe(
      "/api/v1/invoices/1/emails/11111111-2222-4333-8444-555555555555/reconcile",
    );
  });
});

describe("Invoice schema validation", () => {
  const baseDraft = {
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
  };

  it("uses the backend invoice statuses", () => {
    expect(INVOICE_STATUSES).toEqual([
      "DRAFT",
      "PENDING_IRN",
      "ISSUED",
      "CANCELLED",
    ]);
  });

  it("accepts a valid draft input", () => {
    expect(invoiceDraftInputSchema.safeParse(baseDraft).success).toBe(true);
  });

  it("rejects due date before invoice date", () => {
    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        dueDate: "2026-12-01",
      }).success,
    ).toBe(false);
  });

  it("rejects INR invoices with FX fields", () => {
    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        fxRate: "83.5",
        fxRateDate: "2026-12-23",
      }).success,
    ).toBe(false);
  });

  it("requires FX fields and rate date for foreign currency", () => {
    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        currency: "USD",
      }).success,
    ).toBe(false);

    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        currency: "USD",
        fxRate: "83.5",
        fxRateDate: "2026-12-24",
      }).success,
    ).toBe(false);

    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        currency: "USD",
        fxRate: "83.5",
        fxRateDate: "2026-12-23",
      }).success,
    ).toBe(true);
  });

  it("requires a valid billing period for BILLING_PERIOD invoices", () => {
    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        documentType: "BILLING_PERIOD",
      }).success,
    ).toBe(false);

    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        documentType: "BILLING_PERIOD",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      }).success,
    ).toBe(true);
  });

  it("requires a positive quantity", () => {
    expect(
      invoiceDraftInputSchema.safeParse({
        ...baseDraft,
        lines: [{ ...baseDraft.lines[0], quantity: "0" }],
      }).success,
    ).toBe(false);
  });

  it("parses a valid detail response", () => {
    expect(invoiceDetailSchema.safeParse(makeInvoice()).success).toBe(true);
  });

  it("requires the IRN payload to be explicitly verified", () => {
    const baseIrn = {
      irn: "a".repeat(64),
      ackNo: "123",
      ackAt: "2026-12-23T10:00:00.000Z",
      signedQr: "signed-qr",
      signedResponse: "signed-response",
    };

    expect(
      invoiceIrnInputSchema.safeParse({
        ...baseIrn,
        verifiedAgainstApprovedIrp: true,
      }).success,
    ).toBe(true);

    expect(
      invoiceIrnInputSchema.safeParse({
        ...baseIrn,
        verifiedAgainstApprovedIrp: false,
      }).success,
    ).toBe(false);
  });

  it("validates list query filters", () => {
    expect(
      invoiceListQuerySchema.safeParse({
        page: 1,
        limit: 25,
        search: "",
        status: "PENDING_IRN",
      }).success,
    ).toBe(true);

    expect(
      invoiceListQuerySchema.safeParse({
        page: 1,
        limit: 25,
        search: "",
        status: "PENDING_RELEASE",
      }).success,
    ).toBe(false);
  });
});
