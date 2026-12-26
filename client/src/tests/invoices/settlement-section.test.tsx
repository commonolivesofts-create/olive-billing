import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettlementSection from "../../pages/invoices/SettlementSection";
import { clearCsrfToken, setCsrfToken } from "../../api/csrf";
import { errorResponse, jsonResponse, makeInvoice, makeEmail } from "./testServer";
import { renderPage } from "./renderPage";

const invoice = makeInvoice({ status: "ISSUED" });
const input = { type: "CREDIT", noteDate: invoice.invoiceDate, reason: "Original reason", lines: [{ invoiceLineId: invoice.lines[0].id, quantity: null, taxableAmount: "20.00", adjustTax: true }] };
const note = { id: "3", invoiceId: "1", type: "CREDIT", noteNo: null, noteDate: input.noteDate, reason: input.reason, status: "DRAFT", version: 1, input, taxableTotal: "20.00", taxTotal: "3.60", total: "23.60", lines: [] };
const settlement = { creditTotal: "0.00", debitTotal: "0.00", receivedTotal: "0.00", tdsTotal: "0.00", balance: "2360.00", paymentStatus: "UNPAID", overdue: false };
const button = (name: string) =>
  screen.getByRole("button", { name });
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
const click = (name: string) => fireEvent.click(button(name));
let current = { ...note };
let history: ReturnType<typeof makeEmail>[] = [];
let writes: { path: string; body: Record<string, unknown>; headers: Headers }[] = [];
let respond: (path: string, body: Record<string, unknown>) => Response | Promise<Response>;
function successReceipt(body: Record<string, unknown>) {
  return jsonResponse(201, { payment: { ...body, id: "2", invoiceId: "1", status: "ACTIVE", reversalDate: null, reversalReason: null, reversedAt: null, createdAt: "2026-12-26 10:00:00" }, settlement });
}
beforeEach(() => {
  current = { ...note }; history = []; writes = [];
  respond = (path, body) => path.endsWith("/payments") ? successReceipt(body) : jsonResponse(200, current, { headers: { ETag: '"1"' } });
  setCsrfToken("csrf-fixture-token");
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://localhost").pathname;
    if (!init?.method || init.method === "GET") {
      if (path.endsWith("/payments")) return jsonResponse(200, { payments: [], settlement });
      if (path.endsWith("/notes")) return jsonResponse(200, [current]);
      if (path.endsWith("/notes/3")) return jsonResponse(200, current, { headers: { ETag: `"${current.version}"` } });
      if (path.endsWith("/emails")) return jsonResponse(200, history);
      throw new Error(`Unexpected GET ${path}`);
    }
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    writes.push({ path, body, headers: new Headers(init.headers) });
    return respond(path, body);
  }));
});
afterEach(() => { cleanup(); clearCsrfToken(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function mount() {
  renderPage({ element: <SettlementSection invoice={invoice} />, path: "/invoices/:id", initialEntry: "/invoices/1" });
  await waitFor(() => expect(button("Create credit note")).toBeEnabled());
}
async function receipt() { await mount(); change("Received amount", "100.00"); change("Payment mode", "BANK_TRANSFER"); }
async function open() { await mount(); click("Open note"); await screen.findByText("Operation completed."); }
async function completed() { await screen.findByText("Operation completed."); }

describe("Package 03 settlement UI", () => {
  it("corrects a definitive receipt rejection", async () => {
    await receipt(); respond = () => errorResponse(422, "VALIDATION_ERROR"); click("Record payment");
    await screen.findByText("Please review the submitted information.");
    change("Received amount", "90.00"); respond = (_, body) => successReceipt(body); click("Record payment"); await completed();
    expect(writes).toHaveLength(2); expect(writes[1].body.receivedAmount).toBe("90.00"); expect(writes[1].body.requestKey).toBe(writes[0].body.requestKey);
  });
  it("preserves uncertain receipt payload and key", async () => {
    await receipt(); respond = () => errorResponse(503, "SERVICE_UNAVAILABLE"); click("Record payment"); await screen.findByText("The service is temporarily unavailable.");
    change("Received amount", "90.00"); click("Record payment"); await screen.findByText("Retry the original receipt unchanged; check history first."); expect(writes).toHaveLength(1);
    await waitFor(() => expect(button("Record payment")).toBeEnabled()); change("Received amount", "100.00"); respond = (_, body) => successReceipt(body); click("Record payment"); await completed(); expect(writes[1].body).toEqual(writes[0].body);
  });
  it("recovers from excessive payment rejection", async () => {
    await receipt(); change("Received amount", "3000.00"); respond = () => errorResponse(422, "PAYMENT_EXCEEDS_BALANCE"); click("Record payment"); await screen.findByText("Payment exceeds the outstanding balance.");
    change("Received amount", "100.00"); respond = (_, body) => successReceipt(body); click("Record payment"); await completed(); expect(writes[1].body.receivedAmount).toBe("100.00");
  });
  it("prevents duplicate receipt submission while pending", async () => {
    await receipt(); let release!: (response: Response) => void; respond = () => new Promise(resolve => { release = resolve; });
    click("Record payment"); await waitFor(() => expect(writes).toHaveLength(1)); expect(button("Record payment")).toBeDisabled(); const form = button("Record payment").closest("form"); if (!form) throw new Error("Missing receipt form"); fireEvent.submit(form); expect(writes).toHaveLength(1); release(successReceipt(writes[0].body)); await completed();
  });
  it("prevents duplicate note issuance while pending", async () => {
    await open(); let release!: (response: Response) => void; respond = () => new Promise(resolve => { release = resolve; });
    click("Issue saved note"); await waitFor(() => expect(writes).toHaveLength(1)); expect(button("Issue saved note")).toBeDisabled(); click("Issue saved note"); expect(writes).toHaveLength(1); expect(writes[0].headers.get("If-Match")).toBe('"1"'); current = { ...current, status: "ISSUED" }; release(jsonResponse(200, current)); await completed();
  });
  it("blocks issuance with unsaved changes", async () => {
    await open(); expect(button("Issue saved note")).toBeEnabled(); change("Reason", "Changed reason"); expect(button("Issue saved note")).toBeDisabled(); click("Issue saved note"); expect(writes).toHaveLength(0);
  });
  it("blocks stale issuance until explicit reload", async () => {
    await open(); respond = () => errorResponse(412, "VERSION_CONFLICT"); click("Issue saved note"); await screen.findByText("Note changed on server. Reload the note before continuing."); expect(button("Issue saved note")).toBeDisabled();
    current = { ...current, version: 2 }; click("Reload note"); await completed(); expect(button("Issue saved note")).toBeEnabled(); respond = () => jsonResponse(200, { ...current, status: "ISSUED" }); click("Issue saved note"); await completed(); expect(writes[1].headers.get("If-Match")).toBe('"2"');
  });
  it("blocks payment, issuance and delivery for pending IRN", async () => {
    current = { ...current, status: "PENDING_IRN" }; await open(); expect(button("Record payment")).toBeDisabled(); expect(screen.queryByRole("button", { name: "Issue saved note" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Download PDF" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Send note email" })).not.toBeInTheDocument(); expect(button("Attach IRN")).toBeEnabled(); expect(writes).toHaveLength(0);
  });
  it.each([["SENT", "Email accepted by provider."], ["FAILED", "Email failed; review history before resending."], ["UNKNOWN", "Email outcome uncertain; reconcile provider evidence before resending."], ["PENDING", "Email outcome uncertain; reconcile provider evidence before resending."]] as const)("displays %s email outcome and reconciles when needed", async (status, message) => {
    current = { ...current, status: "ISSUED" }; await open(); change("To", "test@example.invalid"); change("Subject", "Test note"); change("Message", "Test message");
    respond = (_, body) => { history = [makeEmail({ deliveryKey: String(body.deliveryKey), status, to: "test@example.invalid" })]; return jsonResponse(200, { deliveryKey: body.deliveryKey, status }); }; click("Send note email"); await screen.findByText(message);
    if (status === "UNKNOWN" || status === "PENDING") { click("Open note"); await screen.findByText("Resolve the outstanding email attempt before switching notes."); change("Provider-confirmed outcome", "SENT"); change("Provider evidence", "Provider evidence confirmed"); respond = () => { history = [{ ...history[0], status: "SENT" }]; return jsonResponse(200, { deliveryKey: history[0].deliveryKey, status: "SENT" }); }; click("Reconcile"); await completed(); expect(writes[1].path).toContain(`/emails/${writes[0].body.deliveryKey}/reconcile`); expect(screen.queryByRole("button", { name: "Reconcile" })).not.toBeInTheDocument(); }
    else expect(screen.queryByRole("button", { name: "Reconcile" })).not.toBeInTheDocument();
  });
});
