import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import InvoiceListPage from "../../pages/invoices/InvoiceListPage";
import {
  installFakeServer,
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

function renderList() {
  return renderPage({
    element: <InvoiceListPage />,
    path: "/invoices",
    initialEntry: "/invoices",
  });
}

describe("Invoice List page", () => {
  it("renders invoices and filters by the backend status enum", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        id: "1",
        status: "DRAFT",
        invoiceNo: null,
      }),
    );
    store.invoices.set(
      "2",
      makeInvoice({
        id: "2",
        status: "PENDING_IRN",
        invoiceNo: "INV/2026-27/0002",
        paymentStatus: "UNPAID",
      }),
    );
    store.invoices.set(
      "3",
      makeInvoice({
        id: "3",
        status: "ISSUED",
        invoiceNo: "INV/2026-27/0003",
        paymentStatus: "UNPAID",
      }),
    );

    renderList();

    const table = await screen.findByRole("table", { name: "Invoices list" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByText("Pending IRN")).toBeInTheDocument();
    expect(within(table).getByText("Issued")).toBeInTheDocument();

    const navigation = screen.getByRole("navigation", {
      name: "Invoices navigation",
    });
    fireEvent.click(
      within(navigation).getByRole("button", { name: "Pending IRN" }),
    );

    await waitFor(() => {
      expect(
        store.requests.some(
          (request) =>
            request.method === "GET" &&
            request.path === "invoices" &&
            request.query.get("status") === "PENDING_IRN",
        ),
      ).toBe(true);
    });

    await waitFor(() => {
      expect(within(table).getAllByRole("row")).toHaveLength(2);
    });
    expect(within(table).getByText("INV/2026-27/0002")).toBeInTheDocument();
  });

  it("sends search text and navigates to create, view, and edit pages", async () => {
    store.invoices.set(
      "1",
      makeInvoice({ id: "1", status: "DRAFT", invoiceNo: null }),
    );

    renderList();

    await screen.findByRole("table", { name: "Invoices list" });

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search invoices" }),
      { target: { value: "Acme" } },
    );

    await waitFor(() => {
      expect(
        store.requests.some(
          (request) => request.query.get("search") === "Acme",
        ),
      ).toBe(true);
    });

    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/invoices/1/edit",
      );
    });

    cleanup();
    renderList();
    await screen.findByRole("table", { name: "Invoices list" });

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/invoices/1");
    });

    cleanup();
    renderList();
    await screen.findByRole("table", { name: "Invoices list" });

    fireEvent.click(screen.getByRole("button", { name: "Create Invoice" }));
    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/invoices/new");
    });
  });

  it("shows an error state when the list request fails", async () => {
    installFakeServer({
      onRequest: (request) => {
        if (request.method === "GET" && request.path === "invoices") {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Request failed",
              data: null,
              error: { code: "SERVICE_UNAVAILABLE", details: [] },
              requestId: "00000000-0000-4000-8000-000000000501",
            }),
            {
              status: 503,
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

    renderList();

    expect(
      await screen.findByText("Unable to load invoices"),
    ).toBeInTheDocument();
  });
});
