import { afterEach, describe, expect, it, vi } from "vitest";

import { clearCsrfToken, setCsrfToken } from "../api/csrf";
import {
  createCustomer,
  listCustomers,
  updateCustomerStatus,
} from "../api/masters";
import {
  customerInputSchema,
  customerSchema,
  masterIdSchema,
} from "../api/masters.schemas";
import {
  formatDecimalForInput,
  normalizeCountryCode,
  validateMasterForm,
} from "../pages/masters/mastersHelpers";

const requestId = "00000000-0000-4000-8000-000000000401";

function mockSuccess(data: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        message: "Success",
        data,
        requestId,
        meta: {
          pagination: {
            page: 1,
            limit: 25,
            totalRecords: Array.isArray(data) ? data.length : 0,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      }),
      {
        status,
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": requestId,
        },
      },
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  clearCsrfToken();
  vi.unstubAllGlobals();
});

describe("Masters API service", () => {
  it("lists customers with pagination query values", async () => {
    const fetchMock = mockSuccess([]);

    const result = await listCustomers({
      page: 2,
      limit: 10,
      search: "olive",
      status: "all",
      sortBy: "name",
      sortOrder: "asc",
    });

    expect(result.data).toEqual([]);
    expect(result.pagination.totalRecords).toBe(0);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "/api/v1/masters/customers?page=2&limit=10&search=olive&status=all&sortBy=name&sortOrder=asc",
    );
    expect((options as RequestInit).credentials).toBe("same-origin");
  });

  it("creates a customer with CSRF and JSON content", async () => {
    setCsrfToken("csrf-masters-token");
    const customer = {
      id: "1",
      customerCode: "CUS-12345678-1234-1234-1234-123456789012",
      name: "Test Customer",
      contact: null,
      email: null,
      phone: null,
      address: "Test address",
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
    };
    const fetchMock = mockSuccess(customer, 201);

    const created = await createCustomer({
      name: customer.name,
      contact: null,
      email: null,
      phone: null,
      address: customer.address,
      country: customer.country,
      state: customer.state,
      pin: null,
      gstin: null,
      gstType: "UNREGISTERED",
      currency: "INR",
      dueDays: 30,
    });

    expect(created.status).toBe(201);
    expect(created.data).toEqual(customer);

    const [url, options] = fetchMock.mock.calls[0];
    const headers = new Headers((options as RequestInit).headers);
    expect(url).toBe("/api/v1/masters/customers");
    expect((options as RequestInit).method).toBe("POST");
    expect(headers.get("X-CSRF-Token")).toBe("csrf-masters-token");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("updates customer status with PATCH", async () => {
    setCsrfToken("csrf-masters-token");
    const customer = {
      id: "1",
      customerCode: "CUS-12345678-1234-1234-1234-123456789012",
      name: "Test Customer",
      contact: null,
      email: null,
      phone: null,
      address: "Test address",
      country: "IN",
      state: "Maharashtra",
      pin: null,
      gstin: null,
      gstType: "UNREGISTERED",
      currency: "INR",
      dueDays: 30,
      active: false,
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    };
    const fetchMock = mockSuccess(customer);

    const updated = await updateCustomerStatus("1", false);

    expect(updated.data.active).toBe(false);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/masters/customers/1/status");
    expect((options as RequestInit).method).toBe("PATCH");
    expect(JSON.parse((options as RequestInit).body as string)).toEqual({
      active: false,
    });
  });

  it("rejects an invalid master identifier before sending a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    let thrown: unknown;
    try {
      updateCustomerStatus("../1", false);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({
      kind: "configuration",
      code: "INVALID_ENDPOINT",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Masters schemas", () => {
  it("validates a complete customer record", () => {
    const customer = customerSchema.parse({
      id: "1",
      customerCode: "CUS-12345678-1234-1234-1234-123456789012",
      name: "Test Customer",
      contact: null,
      email: null,
      phone: null,
      address: "Test address",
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

    expect(customer.id).toBe("1");
  });

  it("rejects a numeric master identifier", () => {
    expect(masterIdSchema.safeParse("0").success).toBe(false);
    expect(masterIdSchema.safeParse("1").success).toBe(true);
  });

  it("rejects invalid customer input", () => {
    expect(
      customerInputSchema.safeParse({
        name: "Test Customer",
        contact: null,
        email: null,
        phone: null,
        address: "Test address",
        country: "IN",
        state: "Maharashtra",
        pin: null,
        gstin: null,
        gstType: "REGISTERED",
        currency: "INR",
        dueDays: 30,
      }).success,
    ).toBe(false);
  });
});

describe("Masters helpers", () => {
  it("normalizes country names and codes", () => {
    expect(normalizeCountryCode("India")).toBe("IN");
    expect(normalizeCountryCode("in")).toBe("IN");
    expect(normalizeCountryCode("United States")).toBe("US");
    expect(normalizeCountryCode("unknown country")).toBeNull();
  });

  it("formats decimal values for input fields", () => {
    expect(formatDecimalForInput("18.000000")).toBe("18");
    expect(formatDecimalForInput("1250.500000")).toBe("1250.5");
    expect(formatDecimalForInput("1000")).toBe("1000");
  });

  it("validates required customer fields", () => {
    const errors = validateMasterForm("customers", {
      name: "",
      contact: "",
      email: "",
      phone: "",
      address: "",
      country: "",
      state: "",
      pin: "",
      gstin: "",
      gstType: "",
      currency: "",
      dueDays: "",
    });

    expect(errors.name).toBe("This field is required.");
    expect(errors.country).toContain("country code");
  });

  it("rejects non-taxable positive GST rates", () => {
    const errors = validateMasterForm("tax-rates", {
      name: "GST 5",
      treatment: "EXEMPT",
      gstPercent: "5",
      effectiveFrom: "2026-12-01",
      effectiveTo: "",
    });

    expect(errors.gstPercent).toMatch(/must use 0%/i);
  });
});
