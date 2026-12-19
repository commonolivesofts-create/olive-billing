import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../src/constants/error-codes.js";
import { AppError } from "../src/utils/app-error.js";
import { requestIdMiddleware } from "../src/middleware/request-id.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { notFound } from "../src/middleware/not-found.js";

const mocks = vi.hoisted(() => ({
  findAuthUserById: vi.fn(),
  readSingleton: vi.fn(),
  writeSingleton: vi.fn(),
  readBanks: vi.fn(),
  bankWrite: vi.fn(),
  setDefaultBank: vi.fn(),
  deleteBank: vi.fn(),
  writeEmail: vi.fn(),
  saveAsset: vi.fn(),
  readAsset: vi.fn(),
  verifyAssets: vi.fn(),
  sendTestEmail: vi.fn(),
  issuedSeriesConflicts: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("../src/modules/auth/user.repository.js", () => ({ findAuthUserById: mocks.findAuthUserById }));
vi.mock("../src/modules/settings/settings.repository.js", () => ({
  readSingleton: mocks.readSingleton,
  writeSingleton: mocks.writeSingleton,
  readBanks: mocks.readBanks,
  bankWrite: mocks.bankWrite,
  setDefaultBank: mocks.setDefaultBank,
  deleteBank: mocks.deleteBank,
  writeEmail: mocks.writeEmail,
  saveAsset: mocks.saveAsset,
  readAsset: mocks.readAsset,
  verifyAssets: mocks.verifyAssets,
  parseJson: (value: unknown) => (typeof value === "string" ? JSON.parse(value) : value),
}));
vi.mock("../src/modules/settings/settings.smtp.js", () => ({ sendTestEmail: mocks.sendTestEmail }));
vi.mock("../src/modules/settings/settings.billing.js", () => ({ issuedSeriesConflicts: mocks.issuedSeriesConflicts }));
vi.mock("../src/database/transaction.js", () => ({
  withTransaction: (work: (conn: unknown) => Promise<unknown>) => work({ execute: mocks.execute }),
}));

import router from "../src/modules/settings/settings.routes.js";
import { encryptSecret } from "../src/modules/settings/settings.crypto.js";

process.env.SESSION_SECRET ??= "test-session-secret-0123456789abcdef";

const app = express();
app.use(requestIdMiddleware, express.json(), (req, _res, next) => {
  req.session = { userId: req.get("X-Test-User") ?? undefined, csrfToken: "test-csrf" } as typeof req.session;
  next();
});
app.use("/api/v1/settings", router);
app.use(notFound, errorHandler);

const base = "/api/v1/settings";
const authed = { "X-Test-User": "1", "X-CSRF-Token": "test-csrf" };
const company = {
  legalName: "Olive Software Private Limited", billingAddress: "Street", state: "Maharashtra", pin: "411001",
  country: "IN", gstRegistrationStatus: "REGISTERED", gstin: "27ABCDE1234F1Z5", pan: "ABCDE1234F",
  cin: null, email: "billing@example.com", phone: null, logoAssetId: null, signatureAssetId: null,
};
const billing = {
  financialYear: "2026-27", invoicePrefix: "INV", startingNumber: 1, padding: 4, creditNotePrefix: "CN",
  debitNotePrefix: "DN", dueDays: 30, currency: "INR", terms: "", notes: "", invoiceFooter: "",
};
const bank = {
  bankName: "Example Bank", accountHolder: "Olive", accountNumber: "0123456789", ifsc: "ABCD0123456",
  swift: null, branch: "Pune", upiId: null, isDefault: true,
};
const tax = { irnApplicability: "PENDING_CONFIRMATION", lutReference: null, lutValidFrom: null, lutValidTo: null, exportTaxTreatment: "PENDING_CONFIRMATION" };
const email = { host: "smtp.example.com", port: 587, encryption: "STARTTLS", username: "u", fromName: "Olive", fromEmail: "billing@example.com" };

const png = Buffer.alloc(32);
Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png, 0);
png.writeUInt32BE(1, 16);
png.writeUInt32BE(1, 20);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

function multipart(bytes: Buffer, filename = "image.png", field = "file"): { contentType: string; body: Buffer } {
  const boundary = "testboundary";
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
      bytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  };
}

function binaryParser(res: NodeJS.ReadableStream, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", chunk => chunks.push(Buffer.from(chunk)));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findAuthUserById.mockResolvedValue({ isActive: true });
  mocks.readSingleton.mockResolvedValue(null);
  mocks.readBanks.mockResolvedValue([]);
  mocks.verifyAssets.mockResolvedValue(true);
  mocks.issuedSeriesConflicts.mockReturnValue(false);
  mocks.execute.mockResolvedValue([[]]);
  mocks.saveAsset.mockResolvedValue("5");
  mocks.bankWrite.mockImplementation(async value => ({ ...value, id: "10" }));
  mocks.setDefaultBank.mockResolvedValue({ ...bank, id: "10", isDefault: true });
  mocks.deleteBank.mockResolvedValue(true);
  mocks.sendTestEmail.mockResolvedValue(undefined);
});

describe("P03 HTTP security and cache behavior", () => {
  it("protects every settings read and write from anonymous access", async () => {
    for (const path of ["/company", "/billing", "/banks", "/tax", "/email", "/assets/1"]) {
      const res = await request(app).get(base + path);
      expect(res.status).toBe(401);
      expect(res.headers["cache-control"]).toBe("private, no-store");
      expect(res.body.error.code).toBe("UNAUTHENTICATED");
    }
    expect((await request(app).post(base + "/banks").send(bank)).status).toBe(401);
    expect(mocks.readBanks).not.toHaveBeenCalled();
    expect(mocks.readAsset).not.toHaveBeenCalled();
  });

  it("rejects an inactive user", async () => {
    mocks.findAuthUserById.mockResolvedValue({ isActive: false });
    expect((await request(app).get(base + "/company").set(authed)).status).toBe(401);
  });

  it("rejects missing and incorrect CSRF tokens on every JSON mutation", async () => {
    for (const headers of [{ "X-Test-User": "1" }, { "X-Test-User": "1", "X-CSRF-Token": "wrong" }]) {
      for (const [method, path] of [["put", "/company"], ["put", "/billing"], ["post", "/banks"], ["delete", "/banks/1"], ["put", "/tax"], ["put", "/email"], ["post", "/email/test"]] as const) {
        const res = await request(app)[method](base + path).set(headers as Record<string, string>).send({});
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("CSRF_INVALID");
      }
    }
    expect(mocks.bankWrite).not.toHaveBeenCalled();
    expect(mocks.writeSingleton).not.toHaveBeenCalled();
  });

  it("rejects cross-site, untrusted origin and untrusted referer mutations", async () => {
    expect((await request(app).post(base + "/banks").set(authed).set("Sec-Fetch-Site", "cross-site").send(bank)).status).toBe(403);
    expect((await request(app).post(base + "/banks").set(authed).set("Origin", "https://untrusted.example.invalid").send(bank)).status).toBe(403);
    expect((await request(app).post(base + "/banks").set(authed).set("Referer", "https://untrusted.example.invalid/page").send(bank)).status).toBe(403);
    expect(mocks.bankWrite).not.toHaveBeenCalled();
  });

  it("accepts the local frontend origin and same-site requests", async () => {
    const res = await request(app).post(base + "/banks").set(authed).set("Origin", "http://127.0.0.1:5173").set("Sec-Fetch-Site", "same-site").send(bank);
    expect(res.status).toBe(201);
  });

  it("requires JSON media type on JSON mutations", async () => {
    const res = await request(app).post(base + "/banks").set(authed).set("Content-Type", "text/plain").send(JSON.stringify(bank));
    expect(res.status).toBe(415);
    expect(mocks.bankWrite).not.toHaveBeenCalled();
  });

  it("sets private no-store on authenticated reads and request IDs on errors", async () => {
    for (const path of ["/company", "/billing", "/banks", "/tax", "/email"]) {
      const res = await request(app).get(base + path).set(authed);
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toBe("private, no-store");
      expect(res.body.requestId).toBe(res.headers["x-request-id"]);
    }
    const invalid = await request(app).put(base + "/company").set(authed).send({});
    expect(invalid.status).toBe(422);
    expect(invalid.headers["cache-control"]).toBe("private, no-store");
    expect(invalid.body.requestId).toBe(invalid.headers["x-request-id"]);
  });
});

describe("P03 settings HTTP contracts", () => {
  it("returns null singletons before first save and saves complete company data", async () => {
    expect((await request(app).get(base + "/company").set(authed)).body.data).toEqual({ company: null });
    const saved = await request(app).put(base + "/company").set(authed).send(company);
    expect(saved.status).toBe(200);
    expect(saved.body.data.company).toEqual(company);
    expect(mocks.verifyAssets).toHaveBeenCalledWith(expect.anything(), null, null);
  });

  it("validates company payloads and rejects unknown assets", async () => {
    const invalid = await request(app).put(base + "/company").set(authed).send({ ...company, pin: "12" });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.details.length).toBeGreaterThan(0);
    mocks.verifyAssets.mockResolvedValueOnce(false);
    expect((await request(app).put(base + "/company").set(authed).send({ ...company, logoAssetId: "99" })).status).toBe(422);
  });

  it("returns billing settings and rejects issued-series conflicts with 409", async () => {
    mocks.readSingleton.mockResolvedValueOnce({ payload: JSON.stringify(billing) });
    expect((await request(app).get(base + "/billing").set(authed)).body.data.billing).toEqual(billing);
    mocks.issuedSeriesConflicts.mockReturnValueOnce(true);
    const conflict = await request(app).put(base + "/billing").set(authed).send({ ...billing, invoicePrefix: "NEW" });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("DUPLICATE_RECORD");
    mocks.issuedSeriesConflicts.mockReturnValueOnce(false);
    expect((await request(app).put(base + "/billing").set(authed).send(billing)).status).toBe(200);
  });

  it("returns banks and maps create/update/default/delete results", async () => {
    mocks.readBanks.mockResolvedValueOnce([{ ...bank, id: "10", isDefault: true }]);
    expect((await request(app).get(base + "/banks").set(authed)).body.data.banks).toHaveLength(1);
    expect((await request(app).post(base + "/banks").set(authed).send(bank)).status).toBe(201);
    expect((await request(app).put(base + "/banks/10").set(authed).send(bank)).status).toBe(200);
    expect((await request(app).put(base + "/banks/10/default").set(authed).send({})).status).toBe(200);
    expect((await request(app).delete(base + "/banks/10").set(authed).send({})).body).toMatchObject({ success: true, data: {} });
    mocks.bankWrite.mockResolvedValueOnce(null);
    expect((await request(app).put(base + "/banks/999").set(authed).send(bank)).status).toBe(404);
    mocks.setDefaultBank.mockResolvedValueOnce(null);
    expect((await request(app).put(base + "/banks/999/default").set(authed).send({})).status).toBe(404);
    mocks.deleteBank.mockResolvedValueOnce(false);
    expect((await request(app).delete(base + "/banks/999").set(authed).send({})).status).toBe(404);
    expect((await request(app).delete(base + "/banks/invalid").set(authed).send({})).status).toBe(422);
  });

  it("maps bank conflicts and validation errors", async () => {
    mocks.deleteBank.mockRejectedValueOnce(new AppError(409, ERROR_CODES.INVALID_STATUS, "Promote another bank before deleting the default bank."));
    const conflict = await request(app).delete(base + "/banks/10").set(authed).send({});
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("INVALID_STATUS");
    expect((await request(app).post(base + "/banks").set(authed).send({ ...bank, ifsc: "INVALID" })).status).toBe(422);
    expect((await request(app).post(base + "/banks").set(authed).send({ ...bank, unknown: true })).status).toBe(422);
  });

  it("preserves pending statutory states and validates LUT details", async () => {
    expect((await request(app).put(base + "/tax").set(authed).send(tax)).status).toBe(200);
    expect(mocks.writeSingleton).toHaveBeenCalledWith("tax_settings", tax);
    expect((await request(app).put(base + "/tax").set(authed).send({ ...tax, exportTaxTreatment: "LUT_WITHOUT_IGST" })).status).toBe(422);
    const lut = { ...tax, exportTaxTreatment: "LUT_WITHOUT_IGST", lutReference: "LUT/2026", lutValidFrom: "2026-04-01", lutValidTo: "2027-03-31" };
    expect((await request(app).put(base + "/tax").set(authed).send(lut)).status).toBe(200);
    expect((await request(app).put(base + "/tax").set(authed).send({ ...lut, lutValidTo: "2026-03-31" })).status).toBe(422);
  });

  it("never returns the SMTP password and preserves it when omitted", async () => {
    mocks.readSingleton.mockResolvedValueOnce({ payload: JSON.stringify(email), encrypted_password: "stored" });
    const read = await request(app).get(base + "/email").set(authed);
    expect(read.body.data.email).toMatchObject({ ...email, hasPassword: true });
    expect(read.body.data.email.password).toBeUndefined();

    mocks.readSingleton.mockResolvedValueOnce({ payload: JSON.stringify(email), encrypted_password: "encrypted" });
    const withPassword = await request(app).put(base + "/email").set(authed).send({ ...email, password: "new-secret" });
    expect(withPassword.status).toBe(200);
    expect(withPassword.body.data.email.password).toBeUndefined();
    expect(withPassword.body.data.email.hasPassword).toBe(true);
    expect(mocks.writeEmail).toHaveBeenCalledWith(email, expect.not.stringContaining("new-secret"), true);
    expect(mocks.writeEmail.mock.calls[0][1]).not.toBe("new-secret");

    mocks.readSingleton.mockResolvedValueOnce({ payload: JSON.stringify(email), encrypted_password: "encrypted" });
    const withoutPassword = await request(app).put(base + "/email").set(authed).send(email);
    expect(withoutPassword.status).toBe(200);
    expect(mocks.writeEmail).toHaveBeenLastCalledWith(email, null, false);
  });

  it("rejects unencrypted SMTP and missing stored credentials", async () => {
    expect((await request(app).put(base + "/email").set(authed).send({ ...email, encryption: "NONE" })).status).toBe(422);
    mocks.readSingleton.mockResolvedValueOnce({ payload: JSON.stringify(email), encrypted_password: null });
    const res = await request(app).post(base + "/email/test").set(authed).send({ recipient: "customer@example.com" });
    expect(res.status).toBe(422);
    expect(mocks.sendTestEmail).not.toHaveBeenCalled();
  });

  it("tests stored SMTP settings with 429 throttle and safe 503 failures", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const stored = { payload: JSON.stringify(email), encrypted_password: encryptSecret("smtp-secret") };
    mocks.readSingleton.mockResolvedValue(stored);

    const sent = await request(app).post(base + "/email/test").set(authed).send({ recipient: "customer@example.com" });
    expect(sent.status).toBe(200);
    expect(sent.body.data).toEqual({ sent: true });
    expect(mocks.sendTestEmail).toHaveBeenCalledWith(expect.objectContaining({ ...email, password: "smtp-secret" }), "customer@example.com");

    now.mockReturnValue(1_005_000);
    const throttled = await request(app).post(base + "/email/test").set(authed).send({ recipient: "customer@example.com" });
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe("RATE_LIMIT_EXCEEDED");

    now.mockReturnValue(1_020_000);
    mocks.sendTestEmail.mockRejectedValueOnce(new Error("SMTP credentials rejected"));
    const failed = await request(app).post(base + "/email/test").set(authed).send({ recipient: "customer@example.com" });
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(failed.text).not.toContain("smtp-secret");

    now.mockReturnValue(1_040_000);
    expect((await request(app).post(base + "/email/test").set(authed).send({ recipient: "invalid" })).status).toBe(422);
  });
});

describe("P03 asset upload and retrieval", () => {
  it("uploads one valid PNG or JPEG from an authenticated same-origin multipart request", async () => {
    for (const [bytes, filename, path, kind] of [[png, "logo.png", "/company/logo", "logo"], [jpeg, "signature.jpg", "/company/signature", "signature"]] as const) {
      const form = multipart(bytes, filename);
      const res = await request(app).post(base + path).set(authed).set("Origin", "http://localhost:5173")
        .set("Content-Type", form.contentType).send(form.body);
      expect(res.status).toBe(200);
      expect(res.body.data.asset).toEqual({ id: "5", url: "/api/v1/settings/assets/5" });
      expect(mocks.saveAsset).toHaveBeenLastCalledWith(kind, kind === "logo" ? "image/png" : "image/jpeg", bytes);
    }
  });

  it("rejects CSRF, cross-site origin, JSON and invalid image uploads", async () => {
    const form = multipart(png);
    expect((await request(app).post(base + "/company/logo").set("X-Test-User", "1").set("Content-Type", form.contentType).send(form.body)).status).toBe(403);
    expect((await request(app).post(base + "/company/logo").set(authed).set("Sec-Fetch-Site", "cross-site").set("Content-Type", form.contentType).send(form.body)).status).toBe(403);
    expect((await request(app).post(base + "/company/logo").set(authed).send({})).status).toBe(415);

    const notImage = multipart(Buffer.from("plain text pretending to be an image"));
    expect((await request(app).post(base + "/company/logo").set(authed).set("Content-Type", notImage.contentType).send(notImage.body)).status).toBe(422);

    const wrongField = multipart(png, "logo.png", "other");
    expect((await request(app).post(base + "/company/logo").set(authed).set("Content-Type", wrongField.contentType).send(wrongField.body)).status).toBe(422);

    const twoParts = Buffer.concat([
      Buffer.from("--testboundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.png\"\r\n\r\n"),
      png,
      Buffer.from("\r\n--testboundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"b.png\"\r\n\r\n"),
      png,
      Buffer.from("\r\n--testboundary--\r\n"),
    ]);
    expect((await request(app).post(base + "/company/logo").set(authed).set("Content-Type", "multipart/form-data; boundary=testboundary").send(twoParts)).status).toBe(422);
    expect(mocks.saveAsset).not.toHaveBeenCalled();
  });

  it("serves stored image bytes with private/no-store and nosniff headers", async () => {
    mocks.readAsset.mockResolvedValueOnce({ mime_type: "image/png", bytes: png, kind: "logo" });
    const res = await request(app).get(base + "/assets/5").set(authed).buffer(true).parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.compare(res.body as Buffer, png)).toBe(0);

    mocks.readAsset.mockResolvedValueOnce({ mime_type: "text/html", bytes: Buffer.from("<script>"), kind: "logo" });
    expect((await request(app).get(base + "/assets/6").set(authed)).status).toBe(404);
    mocks.readAsset.mockResolvedValueOnce(null);
    expect((await request(app).get(base + "/assets/7").set(authed)).status).toBe(404);
    expect((await request(app).get(base + "/assets/bad").set(authed)).status).toBe(422);
  });
});
