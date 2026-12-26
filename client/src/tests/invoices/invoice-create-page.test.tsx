import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import InvoiceCreatePage from "../../pages/invoices/InvoiceCreatePage";
import { installFakeServer, resetStore, store } from "./testServer";
import { renderPage } from "./renderPage";

beforeEach(() => {
  resetStore();
  installFakeServer();
});

afterEach(() => {
  cleanup();
});

function renderCreatePage() {
  return renderPage({
    element: <InvoiceCreatePage />,
    path: "/invoices/new",
    initialEntry: "/invoices/new",
  });
}

async function fillCustomerAndService() {
  await screen.findByLabelText(/^Customer/i);

  fireEvent.change(screen.getByLabelText(/^Customer/i), {
    target: { value: "1" },
  });
  fireEvent.change(screen.getByLabelText(/^Service/i), {
    target: { value: "1" },
  });
}

describe("Invoice Create page", () => {
  it("loads masters, previews, and creates a draft", async () => {
    renderCreatePage();

    await fillCustomerAndService();

    expect(screen.getByLabelText(/^Description/i)).toHaveValue(
      "Consulting services",
    );
    expect(screen.getByLabelText(/^Unit rate/i)).toHaveValue(1000);
    expect(screen.getByLabelText(/^SAC code/i)).toHaveValue("998313");

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    const grandTotalLabel = await screen.findByText("Grand total", {
      selector: "dt",
      exact: true,
    });

    expect(grandTotalLabel.nextElementSibling).toHaveTextContent(
      /^INR\s+2360\.00$/,
    );
    expect(
      store.requests.some(
        (request) =>
          request.method === "POST" && request.path === "invoices/preview",
      ),
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Create Invoice" }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/invoices/");
    });

    const createRequest = store.requests.find(
      (request) => request.method === "POST" && request.path === "invoices",
    );
    expect(createRequest).toBeDefined();
    expect(createRequest?.body).toMatchObject({
      customerId: "1",
      currency: "INR",
      documentType: "ONE_TIME",
      lines: [
        expect.objectContaining({
          description: "Consulting services",
          unit: "Hour",
          taxRateId: "1",
          serviceId: "1",
        }),
      ],
    });
  });

  it("shows validation errors and does not call the API when fields are missing", async () => {
    const { container } = renderCreatePage();

    await screen.findByLabelText(/^Customer/i);

    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByText(/Invalid identifier/i)).toBeInTheDocument();
    expect(
      store.requests.some(
        (request) => request.method === "POST" && request.path === "invoices",
      ),
    ).toBe(false);
  });

  it("shows a backend error when creation fails", async () => {
    installFakeServer({
      onRequest: (request) => {
        if (request.method === "POST" && request.path === "invoices") {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Request failed",
              data: null,
              error: { code: "VALIDATION_ERROR", details: [] },
              requestId: "00000000-0000-4000-8000-000000000501",
            }),
            {
              status: 422,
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

    renderCreatePage();
    await fillCustomerAndService();

    fireEvent.click(screen.getByRole("button", { name: "Create Invoice" }));

    expect(
      await screen.findByText(/Please review the submitted information/i),
    ).toBeInTheDocument();
  });
});
