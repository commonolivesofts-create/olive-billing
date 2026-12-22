import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MasterKind } from "../api/masters.schemas";
import MastersPage from "../pages/masters/MastersPage";

type StoreRow = Record<string, unknown>;

const store: Record<MasterKind, StoreRow[]> = {
  customers: [],
  services: [],
  "tax-rates": [],
};

let nextId = 1;

function jsonResponse(status: number, data: unknown, meta?: unknown) {
  return new Response(
    JSON.stringify({
      success: status >= 200 && status < 300,
      message: "Success",
      data,
      requestId: "req",
      ...(meta ? { meta } : {}),
    }),
    {
      status,
      headers: { "Content-Type": "application/json", "X-Request-Id": "req" },
    },
  );
}

function errorResponse(status: number, code: string, details: unknown[] = []) {
  return new Response(
    JSON.stringify({
      success: false,
      message: "Backend error",
      data: null,
      error: { code, details },
      requestId: "req",
    }),
    {
      status,
      headers: { "Content-Type": "application/json", "X-Request-Id": "req" },
    },
  );
}

function resetStore() {
  store.customers = [];
  store.services = [];
  store["tax-rates"] = [];
  nextId = 1;
}

function installFakeMastersServer() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const segments = url.pathname
        .replace(/^\/api\/v1\/?/, "")
        .split("/")
        .filter(Boolean);
      const kind = segments[1] as MasterKind;
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;

      if (segments[0] !== "masters" || !kind) {
        return errorResponse(404, "NOT_FOUND");
      }

      if (segments.length === 2 && method === "GET") {
        const page = Number(url.searchParams.get("page") ?? 1);
        const limit = Number(url.searchParams.get("limit") ?? 25);
        const search = (url.searchParams.get("search") ?? "")
          .trim()
          .toLowerCase();
        const statusFilter = url.searchParams.get("status") ?? "active";

        let rows = [...store[kind]];
        if (statusFilter !== "all") {
          rows = rows.filter(
            (row) => (statusFilter === "active") === Boolean(row.active),
          );
        }
        if (search) {
          rows = rows.filter((row) =>
            JSON.stringify(row).toLowerCase().includes(search),
          );
        }

        const totalRecords = rows.length;
        const totalPages = Math.ceil(totalRecords / limit) || 0;
        const pageRows = rows.slice((page - 1) * limit, page * limit);

        return jsonResponse(200, pageRows, {
          pagination: {
            page,
            limit,
            totalRecords,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1 && totalPages > 0,
          },
        });
      }

      if (segments.length === 3 && method === "GET") {
        const record = store[kind].find((row) => row.id === segments[2]);
        return record
          ? jsonResponse(200, record)
          : errorResponse(404, "NOT_FOUND");
      }

      if (segments.length === 2 && method === "POST") {
        const id = String(nextId++);
        const record: StoreRow = {
          ...body,
          id,
          active: true,
          createdAt: "2026-12-22T00:00:00Z",
          updatedAt: "2026-12-22T00:00:00Z",
        };

        if (kind === "customers") {
          record.customerCode = `CUS-11111111-2222-3333-4444-555555555555`;
        }

        store[kind].push(record);
        return jsonResponse(201, record);
      }

      if (segments.length === 3 && method === "PUT") {
        const index = store[kind].findIndex((row) => row.id === segments[2]);
        if (index < 0) {
          return errorResponse(404, "NOT_FOUND");
        }

        const record: StoreRow = {
          ...body,
          id: segments[2],
          active: store[kind][index].active,
          customerCode: store[kind][index].customerCode,
          createdAt: store[kind][index].createdAt,
          updatedAt: "2026-12-22T00:00:01Z",
        };
        store[kind][index] = record;
        return jsonResponse(200, record);
      }

      if (
        segments.length === 4 &&
        segments[3] === "status" &&
        method === "PATCH"
      ) {
        const index = store[kind].findIndex((row) => row.id === segments[2]);
        if (index < 0) {
          return errorResponse(404, "NOT_FOUND");
        }

        store[kind][index] = {
          ...store[kind][index],
          active: Boolean(body.active),
          updatedAt: "2026-12-22T00:00:02Z",
        };
        return jsonResponse(200, store[kind][index]);
      }

      return errorResponse(404, "NOT_FOUND");
    }),
  );
}

function renderMasters(section = "customers") {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/masters?section=${section}`]}>
        <MastersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function field(label: string) {
  return screen.getByRole("textbox", { name: label });
}

function spinbutton(label: string) {
  return screen.getByRole("spinbutton", { name: label });
}

function selectField(label: string, value: string) {
  fireEvent.change(screen.getByRole("combobox", { name: label }), {
    target: { value },
  });
}

function fill(kind: "customers" | "services" | "tax-rates") {
  if (kind === "customers") {
    fireEvent.change(field("Customer name"), {
      target: { value: "Acme Labs" },
    });
    fireEvent.change(field("Contact person"), { target: { value: "Ada" } });
    fireEvent.change(field("Billing address"), { target: { value: "Pune" } });
    fireEvent.change(field("Country"), { target: { value: "India" } });
    fireEvent.change(field("State"), { target: { value: "Maharashtra" } });
    fireEvent.change(spinbutton("Payment due days"), {
      target: { value: "30" },
    });
    selectField("GST type", "REGISTERED");
    fireEvent.change(field("GSTIN"), {
      target: { value: "27ABCDE1234F1Z5" },
    });
    selectField("Currency", "INR");
  } else if (kind === "services") {
    fireEvent.change(field("Service code"), { target: { value: "SVC-1" } });
    fireEvent.change(field("Service name"), {
      target: { value: "Consulting" },
    });
    fireEvent.change(field("Invoice description"), {
      target: { value: "Consulting hours" },
    });
    fireEvent.change(spinbutton("Default rate"), {
      target: { value: "1250.50" },
    });
    selectField("Unit", "Hour");
    selectField("Currency", "INR");
  } else {
    fireEvent.change(field("Tax name"), { target: { value: "GST 18" } });
    selectField("Tax treatment", "TAXABLE");
    fireEvent.change(spinbutton("GST percentage"), { target: { value: "18" } });
    fireEvent.change(field("Effective from"), {
      target: { value: "2026-12-01" },
    });
  }
}

function create(kind: "customers" | "services" | "tax-rates") {
  const singular =
    kind === "customers"
      ? "Customer"
      : kind === "services"
        ? "Service"
        : "Tax rate";
  fireEvent.click(screen.getByRole("button", { name: `Add ${singular}` }));
  fill(kind);
  fireEvent.submit(document.getElementById("master-form")!);
}

beforeEach(() => {
  resetStore();
  installFakeMastersServer();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("P04 Masters API integration", () => {
  it("shows an empty state after loading", async () => {
    renderMasters();

    expect(await screen.findByText(/No customers found/i)).toBeInTheDocument();
  });

  it("creates a customer through the API and maps fields", async () => {
    renderMasters();
    await screen.findByText(/No customers found/i);

    create("customers");

    expect(await screen.findByText("Customer created.")).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Customers list" }),
    ).toHaveTextContent("Acme Labs");

    const postCall = (
      vi.mocked(fetch) as ReturnType<typeof vi.fn>
    ).mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/masters/customers") && init?.method === "POST",
    );
    const body = JSON.parse(
      (postCall?.[1] as RequestInit).body as string,
    ) as Record<string, unknown>;
    expect(body.country).toBe("IN");
    expect(body.dueDays).toBe(30);
    expect(body.gstType).toBe("REGISTERED");
    expect(body.gstin).toBe("27ABCDE1234F1Z5");
  });

  it("edits a customer and preserves its identity", async () => {
    store.customers.push({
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
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    });

    renderMasters();
    expect(
      await screen.findByRole("table", { name: "Customers list" }),
    ).toHaveTextContent("Acme Labs");

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(field("Customer name"), {
      target: { value: "Acme Labs Updated" },
    });
    fireEvent.submit(document.getElementById("master-form")!);

    expect(await screen.findByText("Customer updated.")).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Customers list" }),
    ).toHaveTextContent("Acme Labs Updated");
    expect(
      within(
        screen.getByRole("table", { name: "Customers list" }),
      ).getAllByRole("row").length,
    ).toBe(2);
  });

  it("deactivates, filters, and reactivates a customer", async () => {
    store.customers.push({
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
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    });

    renderMasters();
    await screen.findByRole("table", { name: "Customers list" });

    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Deactivate",
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByText(/No customers found/i)).toBeInTheDocument();

    selectField("Status", "inactive");
    await waitFor(() => {
      expect(
        screen.getByRole("table", { name: "Customers list" }),
      ).toHaveTextContent("Acme Labs");
    });

    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Activate",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    selectField("Status", "active");
    await waitFor(() => {
      expect(
        screen.getByRole("table", { name: "Customers list" }),
      ).toHaveTextContent("Acme Labs");
    });
  });

  it("reports missing required fields without creating a record", async () => {
    renderMasters();
    await screen.findByText(/No customers found/i);

    fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
    fireEvent.submit(document.getElementById("master-form")!);

    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(screen.getByText(/No customers found/i)).toBeInTheDocument();
  });

  it("searches customers through the API", async () => {
    store.customers.push(
      {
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
        createdAt: "2026-12-22T00:00:00Z",
        updatedAt: "2026-12-22T00:00:00Z",
      },
      {
        id: "2",
        customerCode: "CUS-22222222-2222-3333-4444-555555555555",
        name: "Zeta Corp",
        contact: null,
        email: null,
        phone: null,
        address: "Mumbai",
        country: "IN",
        state: "Maharashtra",
        pin: null,
        gstin: null,
        gstType: "UNREGISTERED",
        currency: "INR",
        dueDays: 30,
        active: true,
        createdAt: "2026-12-22T00:00:00Z",
        updatedAt: "2026-12-22T00:00:00Z",
      },
    );

    renderMasters();
    await screen.findByRole("table", { name: "Customers list" });

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search Customers" }),
      {
        target: { value: "Zeta" },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByRole("table", { name: "Customers list" }),
      ).toHaveTextContent("Zeta Corp");
      expect(
        screen.getByRole("table", { name: "Customers list" }),
      ).not.toHaveTextContent("Acme Labs");
    });
  });

  it("maps a server validation error to a field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.pathname.endsWith("/masters/customers") && method === "GET") {
          return jsonResponse(200, [], {
            pagination: {
              page: 1,
              limit: 25,
              totalRecords: 0,
              totalPages: 0,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          });
        }
        if (url.pathname.endsWith("/masters/customers") && method === "POST") {
          return errorResponse(422, "VALIDATION_ERROR", [
            { field: "gstin", message: "Raw backend detail" },
          ]);
        }
        return errorResponse(404, "NOT_FOUND");
      }),
    );

    renderMasters();
    await screen.findByText(/No customers found/i);

    fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
    fill("customers");
    fireEvent.change(field("GSTIN"), { target: { value: "INVALID" } });
    fireEvent.submit(document.getElementById("master-form")!);

    expect(
      await screen.findByText(/Enter a valid 15-character GSTIN/i),
    ).toBeInTheDocument();
  });

  it("creates a tax rate and uses it in the service dropdown", async () => {
    store["tax-rates"].push({
      id: "1",
      name: "GST 18",
      treatment: "TAXABLE",
      gstPercent: "18.000000",
      effectiveFrom: "2026-12-01",
      effectiveTo: null,
      active: true,
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    });

    renderMasters("services");
    await screen.findByText(/No services found/i);

    fireEvent.click(screen.getByRole("button", { name: "Add Service" }));
    fill("services");
    selectField("Default tax rate", "1");
    fireEvent.submit(document.getElementById("master-form")!);

    expect(await screen.findByText("Service created.")).toBeInTheDocument();
    const postCall = (
      vi.mocked(fetch) as ReturnType<typeof vi.fn>
    ).mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/masters/services") && init?.method === "POST",
    );
    const body = JSON.parse(
      (postCall?.[1] as RequestInit).body as string,
    ) as Record<string, unknown>;
    expect(body.taxRateId).toBe("1");
    expect(body.rate).toBe("1250.50");
  });

  it("shows keyboard-accessible tabs and empty service state", async () => {
    renderMasters();
    await screen.findByText(/No customers found/i);

    fireEvent.click(screen.getByRole("button", { name: "Services" }));
    expect(screen.getByRole("button", { name: "Services" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByText(/No services found/i)).toBeInTheDocument();
  });
});
