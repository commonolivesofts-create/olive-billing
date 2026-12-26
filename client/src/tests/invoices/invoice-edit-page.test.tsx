import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import InvoiceEditPage from "../../pages/invoices/InvoiceEditPage";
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

function renderEdit(id = "1") {
  return renderPage({
    element: <InvoiceEditPage />,
    path: "/invoices/:id/edit",
    initialEntry: `/invoices/${id}/edit`,
  });
}

describe("Invoice Edit page", () => {
  it("loads a draft invoice and updates it with If-Match", async () => {
    store.invoices.set("1", makeInvoice({ status: "DRAFT", version: 3 }));

    renderEdit();

    expect(
      await screen.findByRole("heading", { name: "Edit Invoice" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Customer/i)).toHaveValue("1");
    expect(screen.getByLabelText(/^Description/i)).toHaveValue(
      "Consulting services",
    );

    fireEvent.change(screen.getByLabelText(/^Notes/i), {
      target: { value: "Updated notes" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Update Invoice" }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/invoices/1");
    });

    const updateRequest = store.requests.find(
      (request) => request.method === "PUT" && request.path === "invoices/1",
    );
    expect(updateRequest).toBeDefined();
    expect(updateRequest?.headers.get("If-Match")).toBe('"3"');
    expect(updateRequest?.body).toMatchObject({
      customerId: "1",
      notes: "Updated notes",
    });
    expect(store.invoices.get("1")?.version).toBe(4);
  });

  it("blocks editing an issued invoice", async () => {
    store.invoices.set(
      "1",
      makeInvoice({
        status: "ISSUED",
        invoiceNo: "INV/2026-27/0001",
        paymentStatus: "UNPAID",
      }),
    );

    renderEdit();

    expect(
      await screen.findByText("Cannot edit this invoice"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Update Invoice" }),
    ).not.toBeInTheDocument();
  });

  it("shows validation errors and does not send the update when a line is invalid", async () => {
    store.invoices.set("1", makeInvoice({ status: "DRAFT", version: 3 }));

    const { container } = renderEdit();
    await screen.findByRole("heading", { name: "Edit Invoice" });

    fireEvent.change(screen.getByLabelText(/^Description/i), {
      target: { value: "" },
    });
    fireEvent.submit(container.querySelector("form")!);

    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
    expect(store.requests.some((request) => request.method === "PUT")).toBe(
      false,
    );
  });
});
