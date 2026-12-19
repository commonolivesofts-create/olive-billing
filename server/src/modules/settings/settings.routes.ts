import express, { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { ERROR_CODES } from '../../constants/error-codes.js';
import { AppError } from '../../utils/app-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { findAuthUserById } from '../auth/user.repository.js';
import { withTransaction } from '../../database/transaction.js';
import { companySchema, billingSchema, bankSchema, taxSchema, emailSchema, recipientSchema } from './settings.schemas.js';
import { readSingleton, writeSingleton, readBanks, bankWrite, setDefaultBank, deleteBank, writeEmail, parseJson, saveAsset, readAsset, verifyAssets } from './settings.repository.js';
import { sendTestEmail } from './settings.smtp.js';
import { issuedSeriesConflicts } from './settings.billing.js';
import { encryptSecret, decryptSecret } from './settings.crypto.js';

const router = Router();
const idPattern = /^[1-9][0-9]{0,19}$/;
const allowedAssetMimes = new Set(['image/png', 'image/jpeg']);
const fail = (status: number, code: typeof ERROR_CODES[keyof typeof ERROR_CODES], msg: string): never => { throw new AppError(status, code, msg); };
const reqId = (req: Request) => req.res?.locals.requestId as string;
const success = (req: Request, res: Parameters<typeof sendSuccess>[0], msg: string, data: unknown, status = 200) => sendSuccess(res, status, msg, data, reqId(req));

const auth: RequestHandler = async (req, _res, next) => {
  req.res?.setHeader('Cache-Control', 'private, no-store');
  try {
    const id = req.session.userId;
    if (!id || !(await findAuthUserById(id))?.isActive) fail(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required');
    next();
  } catch (error) { next(error); }
};
const csrf = csrfProtection();
const csrfMultipart = csrfProtection({ requireJson: false, requireMultipart: true });

const validate = <T>(schema: z.ZodType<T>, body: unknown): T => {
  const result = schema.safeParse(body);
  if (!result.success) throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'Validation failed', result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })));
  return result.data;
};
const guarded = (fn: RequestHandler): RequestHandler => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(auth);

router.get('/company', guarded(async (req, res) => {
  const row = await readSingleton('company_settings');
  success(req, res, 'Company settings retrieved', { company: row ? parseJson(row.payload) : null });
}));
router.put('/company', csrf, guarded(async (req, res) => {
  const value = validate(companySchema, req.body);
  await withTransaction(async conn => {
    if (!await verifyAssets(conn, value.logoAssetId, value.signatureAssetId)) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Unknown company asset');
    await conn.execute('INSERT INTO company_settings (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)', [JSON.stringify(value)]);
  });
  success(req, res, 'Company settings saved', { company: value });
}));

router.get('/billing', guarded(async (req, res) => {
  const row = await readSingleton('billing_settings');
  success(req, res, 'Billing settings retrieved', { billing: row ? parseJson(row.payload) : null });
}));
router.put('/billing', csrf, guarded(async (req, res) => {
  const value = validate(billingSchema, req.body);
  await withTransaction(async conn => {
    const [settingsRows] = await conn.execute<import('mysql2/promise').RowDataPacket[]>('SELECT payload FROM billing_settings WHERE id=1 FOR UPDATE');
    const previous = settingsRows[0] ? parseJson(settingsRows[0].payload) : null;
    const [rows] = await conn.execute<import('mysql2/promise').RowDataPacket[]>('SELECT document_type,financial_year,prefix,last_issued_number FROM document_sequences WHERE financial_year=? FOR UPDATE', [value.financialYear]);
    if (issuedSeriesConflicts(value, previous, rows.map(row => ({ document_type: row.document_type, prefix: row.prefix, last_issued_number: row.last_issued_number }))))
      fail(409, ERROR_CODES.DUPLICATE_RECORD, 'Cannot change an issued document series');
    await conn.execute('INSERT INTO billing_settings (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)', [JSON.stringify(value)]);
  });
  success(req, res, 'Billing settings saved', { billing: value });
}));

router.get('/banks', guarded(async (req, res) => success(req, res, 'Bank accounts retrieved', { banks: await readBanks() })));
router.post('/banks', csrf, guarded(async (req, res) => {
  const value = validate(bankSchema, req.body);
  success(req, res, 'Bank account created', { bank: await bankWrite(value) }, 201);
}));
const paramId = (req: Request) => {
  const id = String(req.params.id);
  if (!idPattern.test(id)) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid resource ID');
  return id;
};
router.put('/banks/:id', csrf, guarded(async (req, res) => {
  const bank = await bankWrite(validate(bankSchema, req.body), paramId(req));
  if (!bank) fail(404, ERROR_CODES.NOT_FOUND, 'Bank account not found');
  success(req, res, 'Bank account updated', { bank });
}));
router.put('/banks/:id/default', csrf, guarded(async (req, res) => {
  const updated = await setDefaultBank(paramId(req));
  if (!updated) fail(404, ERROR_CODES.NOT_FOUND, 'Bank account not found');
  success(req, res, 'Default bank updated', { bank: updated });
}));
router.delete('/banks/:id', csrf, guarded(async (req, res) => {
  if (!await deleteBank(paramId(req))) fail(404, ERROR_CODES.NOT_FOUND, 'Bank account not found');
  success(req, res, 'Bank account deleted', {});
}));

router.get('/tax', guarded(async (req, res) => {
  const row = await readSingleton('tax_settings');
  success(req, res, 'Tax settings retrieved', { tax: row ? parseJson(row.payload) : null });
}));
router.put('/tax', csrf, guarded(async (req, res) => {
  const value = validate(taxSchema, req.body);
  await writeSingleton('tax_settings', value);
  success(req, res, 'Tax settings saved', { tax: value });
}));

router.get('/email', guarded(async (req, res) => {
  const row = await readSingleton('email_settings');
  success(req, res, 'Email settings retrieved', { email: row ? { ...parseJson(row.payload), hasPassword: !!row.encrypted_password } : null });
}));
router.put('/email', csrf, guarded(async (req, res) => {
  const value = validate(emailSchema, req.body);
  const { password, ...publicData } = value;
  await writeEmail(publicData, password ? encryptSecret(password) : null, password !== undefined);
  const row = await readSingleton('email_settings');
  success(req, res, 'Email settings saved', { email: { ...publicData, hasPassword: !!row?.encrypted_password } });
}));

// Process-global 15-second test-email throttle accepted for the single-admin MVP.
let lastTestEmailAt = 0;
router.post('/email/test', csrf, guarded(async (req, res) => {
  const { recipient } = validate(recipientSchema, req.body);
  const row = await readSingleton('email_settings');
  if (!row?.encrypted_password) throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'SMTP settings and password required');
  if (Date.now() - lastTestEmailAt < 15000) fail(429, ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Please wait before testing again');
  lastTestEmailAt = Date.now();
  try {
    await sendTestEmail({ ...parseJson(row.payload), password: decryptSecret(row.encrypted_password) } as Parameters<typeof sendTestEmail>[0], recipient);
  } catch {
    fail(503, ERROR_CODES.SERVICE_UNAVAILABLE, 'SMTP test failed');
  }
  success(req, res, 'Test email accepted by SMTP server', { sent: true });
}));

// Bounded multipart image upload. Only a single `file` part containing a real PNG or JPEG is accepted.
const imageBytes = express.raw({ type: 'multipart/form-data', limit: '3mb' });
function multipartImage(req: Request): { mime: string; bytes: Buffer } {
  const contentType = req.get('content-type') ?? '';
  if (!/^multipart\/form-data\b/i.test(contentType)) fail(415, ERROR_CODES.BAD_REQUEST, 'Multipart request body required');
  const boundaryMatch = /boundary=(?:"([^"]{1,70})"|([^;]{1,70}))/.exec(contentType);
  if (!boundaryMatch) throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'Multipart boundary required');
  const boundaryValue = boundaryMatch[1] ?? boundaryMatch[2];
  if (/[\r\n]/.test(boundaryValue)) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid multipart boundary');
  const raw = req.body;
  if (!Buffer.isBuffer(raw)) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Multipart body required');
  const boundary = Buffer.from('--' + boundaryValue);
  const start = raw.indexOf(boundary);
  if (start !== 0) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid multipart body');
  const headerEnd = raw.indexOf(Buffer.from('\r\n\r\n'), boundary.length);
  if (headerEnd < 0 || headerEnd > 2048) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid multipart headers');
  const headers = raw.subarray(boundary.length, headerEnd).toString('latin1');
  if (!/Content-Disposition:[^\r\n]*\bname="file"/i.test(headers)) fail(422, ERROR_CODES.VALIDATION_ERROR, 'File field required');
  const end = raw.indexOf(Buffer.concat([Buffer.from('\r\n'), boundary]), headerEnd + 4);
  if (end < 0) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid multipart termination');
  const bytes = raw.subarray(headerEnd + 4, end);
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Image must be 2 MiB or smaller');
  const png = bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0;
  const jpeg = bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
  if (!png && !jpeg) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Only PNG or JPEG images allowed');
  const trailing = raw.subarray(end + 2 + boundary.length).toString('latin1');
  if (!trailing.startsWith('--')) fail(422, ERROR_CODES.VALIDATION_ERROR, 'Only one file allowed');
  return { mime: png ? 'image/png' : 'image/jpeg', bytes };
}
for (const kind of ['logo', 'signature'] as const) {
  router.post('/company/' + kind, csrfMultipart, imageBytes, guarded(async (req, res) => {
    const { mime, bytes } = multipartImage(req);
    const id = await saveAsset(kind, mime, bytes);
    success(req, res, 'Company asset uploaded', { asset: { id, url: '/api/v1/settings/assets/' + id } });
  }));
}
router.get('/assets/:id', guarded(async (req, res) => {
  const asset = await readAsset(paramId(req));
  if (!asset || !allowedAssetMimes.has(asset.mime_type)) fail(404, ERROR_CODES.NOT_FOUND, 'Asset not found');
  res.setHeader('Content-Type', asset.mime_type);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Length', String(asset.bytes.length));
  res.send(asset.bytes);
}));

export default router;
