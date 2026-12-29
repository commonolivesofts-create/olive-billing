import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PaymentsPage from "../../pages/payments/PaymentsPage";
import { NAVIGATION_ITEMS } from "../../app/navigation";
import { ROUTE_PATHS } from "../../app/routePaths";
import { installFakeServer, jsonResponse, makeInvoice, resetStore, store } from "../invoices/testServer";
import { renderPage } from "../invoices/renderPage";

beforeEach(() => { resetStore(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Payments entry point", () => {
  it("enables the Payments navigation", () => {
    expect(NAVIGATION_ITEMS.find(item => item.id === "payments")).toMatchObject({ enabled: true, path: "/payments" });
    expect(ROUTE_PATHS.PAYMENT_DETAIL).toBe("/payments/:id");
  });
  it("lists issued invoices only and links to their payment history", async () => {
    store.invoices.set("1", makeInvoice({ id: "1", status: "ISSUED", invoiceNo: "INV/2026-27/0001" }));
    store.invoices.set("2", makeInvoice({ id: "2", status: "DRAFT", invoiceNo: null }));
    installFakeServer();
    renderPage({ element: <PaymentsPage />, path: "/payments", initialEntry: "/payments" });
    expect(await screen.findByRole("link", { name: "Manage payments" })).toHaveAttribute("href", "/payments/1");
    expect(screen.getAllByRole("link", { name: "Manage payments" })).toHaveLength(1);
    expect(store.requests.some(r => r.path === "invoices" && r.query.get("status") === "ISSUED")).toBe(true);
  });
  it("loads existing settlement history and receipt form", async () => {
    store.invoices.set("1", makeInvoice({ id: "1", status: "ISSUED", invoiceNo: "INV/2026-27/0001" }));
    installFakeServer({ onRequest: r => {
      if (r.path === "invoices/1/payments") return jsonResponse(200, { payments: [], settlement: { creditTotal:"0.00", debitTotal:"0.00", receivedTotal:"0.00", tdsTotal:"0.00", balance:"100.00", paymentStatus:"UNPAID", overdue:false } });
      if (r.path === "invoices/1/notes") return jsonResponse(200, []);
      return undefined;
    }});
    renderPage({ element: <PaymentsPage />, path: "/payments/:id", initialEntry: "/payments/1" });
    expect(await screen.findByText("No payments recorded.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Record payment" })).toBeEnabled());
    expect(screen.getByLabelText("Received amount")).toBeInTheDocument();
  });
  it("blocks payment forms for non-issued invoices", async () => {
    store.invoices.set("1", makeInvoice({ id: "1", status: "DRAFT", invoiceNo: null }));
    installFakeServer();
    renderPage({ element: <PaymentsPage />, path: "/payments/:id", initialEntry: "/payments/1" });
    expect(await screen.findByText("Payments are available only for issued invoices.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record payment" })).not.toBeInTheDocument();
  });
});
