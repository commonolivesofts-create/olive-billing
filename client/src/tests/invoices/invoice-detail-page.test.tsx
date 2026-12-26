import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import InvoiceDetailPage from "../../pages/invoices/InvoiceDetailPage";
import {
  installFakeServer,
  makeEmail,
  makeInvoice,
  resetStore,
  store,
} from "./testServer";
import { renderPage } from "./renderPage";

beforeEach(() => {
  resetStore();
  installFakeServer();
});

afterEach(() => {
  cleanup();
});

function renderDetail(id = "1") {
  return renderPage({
    element: <InvoiceDetailPage />,
    path: "/invoices/:id",
    initialEntry: `/invoices/${id}`,
  });
}

describe("Invoice Detail page", () => {
  it("shows draft detail and only the draft actions", async () => {
    store.invoices.set("1", makeInvoice({ status: "DRAFT" }));

    renderDetail();

    expect(
      await screen.findByRole("heading", { name: /Draft invoice #1/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Acme Labs")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit Invoice" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Issue Invoice" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Attach IRN" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel Invoice" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Generate PDF" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send Invoice Email" }),
    ).not.toBeInTheDocument();
  });

  it("issues a draft after confirmation", async () => {
    store.invoices.set("1", makeInvoice({ status: "DRAFT", version: 3 }));

    renderDetail();
    await screen.findByRole("heading", { name: /Draft invoice #1/i });

    fireEvent.click(screen.getByRole("button", { name: "Issue Invoice" }));

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Issue invoice" }),
    );

    expect(await screen.findByText("Invoice issued.")).toBeInTheDocument();
    expect(store.invoices.get("1")?.status).toBe("ISSUED");

    const issueRequest = store.requests.find(
      (request) =>
        request.method === "POST" && request.path === "invoices/1/issue",
    );
    expect(issueRequest?.headers.get("If-Match")).toBe('"3"');
  });

  it("requires explicit IRP verification before attaching an IRN", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "PENDING_IRN",
        invoiceNo: "INV/2026-27/0001",
        paymentStatus: "UNPAID",
        snapshot: { tax: { irnApplicability: "APPLICABLE" } },
      }),
    );

    renderDetail();
    await screen.findByRole("heading", { name: /INV\/2026-27\/0001/i });

    expect(
      screen.queryByRole("button", { name: "Edit Invoice" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Issue Invoice" }),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^IRN/i), {
      target: { value: "a".repeat(64) },
    });
    fireEvent.change(screen.getByLabelText(/^Acknowledgement number/i), {
      target: { value: "123" },
    });
    fireEvent.change(screen.getByLabelText(/^Acknowledgement date/i), {
      target: { value: "2026-12-23T10:00" },
    });
    fireEvent.change(screen.getByLabelText(/^Signed QR payload/i), {
      target: { value: "signed-qr" },
    });
    fireEvent.change(screen.getByLabelText(/^Signed response/i), {
      target: { value: "signed-response" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Attach IRN" }));

    expect(
      await screen.findByText(
        /Confirm the IRP verification before attaching the IRN/i,
      ),
    ).toBeInTheDocument();
    expect(
      store.requests.some((request) => request.path === "invoices/1/irn"),
    ).toBe(false);

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /I verified these values against the approved IRP/i,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Attach IRN" }));

    expect(
      await screen.findByText("IRN details attached."),
    ).toBeInTheDocument();

    const irnRequest = store.requests.find(
      (request) => request.path === "invoices/1/irn",
    );
    expect(irnRequest?.body).toMatchObject({
      verifiedAgainstApprovedIrp: true,
      ackNo: "123",
    });
    expect(store.invoices.get("1")?.status).toBe("ISSUED");
  });

  it("cancels a pending-IRN invoice with a reason", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "PENDING_IRN",
        invoiceNo: "INV/2026-27/0001",
        paymentStatus: "UNPAID",
      }),
    );

    renderDetail();
    await screen.findByRole("heading", { name: /INV\/2026-27\/0001/i });

    fireEvent.change(screen.getByLabelText(/^Cancellation reason/i), {
      target: { value: "Customer requested cancellation" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel Invoice" }));

    expect(await screen.findByText("Invoice cancelled.")).toBeInTheDocument();
    expect(store.invoices.get("1")?.status).toBe("CANCELLED");
  });

  it("generates a PDF for an issued invoice", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "ISSUED",
        invoiceNo: "INV/2026-27/0001",
        issuedAt: "2026-12-23T10:00:00.000Z",
        paymentStatus: "UNPAID",
      }),
    );

    renderDetail();
    await screen.findByRole("heading", { name: /INV\/2026-27\/0001/i });

    fireEvent.click(screen.getByRole("button", { name: "Generate PDF" }));

    expect(await screen.findByText(/PDF ready/i)).toBeInTheDocument();
    expect(
      store.requests.some(
        (request) =>
          request.method === "POST" && request.path === "invoices/1/pdf",
      ),
    ).toBe(true);
  });

  it("shows email history, sends an email, and reconciles an uncertain attempt", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "ISSUED",
        invoiceNo: "INV/2026-27/0001",
        issuedAt: "2026-12-23T10:00:00.000Z",
        paymentStatus: "UNPAID",
      }),
    );
    store.emails.set("1", [makeEmail({ id: "existing-attempt", status: "UNKNOWN" })]);

    renderDetail();
    await screen.findByRole("heading", { name: /INV\/2026-27\/0001/i });

    expect(await screen.findByText("customer@example.com")).toBeInTheDocument();
    expect(screen.getByText("Unknown")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reconcile" }));

    fireEvent.change(screen.getByLabelText(/^Reason/i), {
      target: { value: "SMTP provider confirmed rejection." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save reconciliation" }),
    );

    expect(
      await screen.findByText("Email status reconciled."),
    ).toBeInTheDocument();
    expect(store.emails.get("1")?.[0].status).toBe("SENT");

    fireEvent.change(screen.getByLabelText(/^To/i), {
      target: { value: "billing@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Subject/i), {
      target: { value: "Invoice INV/2026-27/0001" },
    });
    fireEvent.change(screen.getByLabelText(/^Message/i), {
      target: { value: "Please find the invoice attached." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Send Invoice Email" }));

    expect(
      await screen.findByText(/Email attempt recorded with status SENT/i),
    ).toBeInTheDocument();

    expect(within(screen.getByRole("table", { name: "Invoice emails" })).getAllByRole("row")).toHaveLength(3);

    const emailRequest = store.requests.find(
      (request) =>
        request.method === "POST" && request.path === "invoices/1/emails",
    );
    expect(emailRequest?.body).toMatchObject({
      to: "billing@example.com",
      subject: "Invoice INV/2026-27/0001",
    });
    expect((emailRequest?.body as { deliveryKey: string }).deliveryKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it("shows an API error when an operation fails", async () => {
    store.invoices.set("1", makeInvoice({ status: "DRAFT" }));

    installFakeServer({
      onRequest: (request) => {
        if (request.path === "invoices/1/issue") {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Request failed",
              data: null,
              error: { code: "INVALID_STATUS", details: [] },
              requestId: "00000000-0000-4000-8000-000000000501",
            }),
            {
              status: 409,
              headers: {
                "Content-Type": "application/json",
                "X-Request-Id": "00000000-0000-4000-8000-000000000501",
              },
            },
          );
        }
        return undefined;
      },
    });

    renderDetail();
    await screen.findByRole("heading", { name: /Draft invoice #1/i });

    fireEvent.click(screen.getByRole("button", { name: "Issue Invoice" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Issue invoice" }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/This action is not allowed in the current status/i),
      ).toBeInTheDocument();
    });
  });
});
