import type { PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { ERROR_CODES } from '../../constants/error-codes.js';
import { pool } from '../../database/pool.js';
import { withTransaction } from '../../database/transaction.js';
import { AppError } from '../../utils/app-error.js';

interface JsonRow extends RowDataPacket { payload: string | Record<string, unknown>; encrypted_password: string | null; id: string; is_default: number }
interface BankRow extends RowDataPacket { id: string | number; payload: string | Record<string, unknown>; is_default: number }

export const parseJson = (value: unknown): Record<string, unknown> =>
  typeof value === 'string' ? JSON.parse(value) as Record<string, unknown> : value as Record<string, unknown>;

const mapBank = (row: BankRow) => ({ ...parseJson(row.payload), id: String(row.id), isDefault: Number(row.is_default) === 1 });

export async function readSingleton(table: 'company_settings' | 'billing_settings' | 'tax_settings' | 'email_settings') {
  const conn = await pool.getConnection();
  try { const [rows] = await conn.execute<JsonRow[]>(`SELECT * FROM ${table} WHERE id=1`); return rows[0] ?? null; }
  finally { conn.release(); }
}

export async function writeSingleton(table: 'company_settings' | 'billing_settings' | 'tax_settings', value: unknown) {
  await withTransaction(async conn => { await conn.execute(`INSERT INTO ${table} (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)`, [JSON.stringify(value)]); });
}

export async function writeEmail(value: unknown, encrypted: string | null, replace: boolean) {
  await withTransaction(async conn => {
    await conn.execute('INSERT INTO email_settings (id,payload,encrypted_password) VALUES (1,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),encrypted_password=IF(?,VALUES(encrypted_password),encrypted_password)', [JSON.stringify(value), encrypted, replace ? 1 : 0]);
  });
}

export async function readBanks() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.execute<BankRow[]>('SELECT id,payload,is_default FROM bank_accounts ORDER BY id');
    return rows.map(mapBank);
  } finally { conn.release(); }
}

export async function readBank(id: string) {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.execute<BankRow[]>('SELECT id,payload,is_default FROM bank_accounts WHERE id=?', [id]);
    return rows[0] ? mapBank(rows[0]) : null;
  } finally { conn.release(); }
}

const conflict = (message: string): never => { throw new AppError(409, ERROR_CODES.INVALID_STATUS, message); };

function sameAccount(left: Record<string, unknown>, right: Record<string, unknown>): boolean {
  return typeof left.accountNumber === 'string' && typeof right.accountNumber === 'string' &&
    left.accountNumber === right.accountNumber && left.ifsc === right.ifsc;
}

async function lockBanks(conn: PoolConnection): Promise<BankRow[]> {
  const [rows] = await conn.query<BankRow[]>('SELECT id,payload,is_default FROM bank_accounts ORDER BY id FOR UPDATE');
  return rows;
}

async function handleBankWrite<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); }
  catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'ER_DUP_ENTRY') throw new AppError(409, ERROR_CODES.DUPLICATE_RECORD, 'Bank account conflicts with an existing or concurrent change.');
    if (code === 'ER_LOCK_DEADLOCK' || code === 'ER_LOCK_WAIT_TIMEOUT')
      throw new AppError(409, ERROR_CODES.INVALID_STATUS, 'Concurrent bank update conflict. Refresh and try again.');
    throw error;
  }
}

export async function bankWrite(value: Record<string, unknown> & { isDefault: boolean }, id?: string) {
  return handleBankWrite(() => withTransaction(async conn => {
    const rows = await lockBanks(conn);
    const existing = id ? rows.find(row => String(row.id) === id) : undefined;
    if (id && !existing) return null;
    if (rows.some(row => String(row.id) !== (id ?? '') && sameAccount(parseJson(row.payload), value)))
      throw new AppError(409, ERROR_CODES.DUPLICATE_RECORD, 'A bank account with this account number and IFSC already exists.');

    const payload: Record<string, unknown> = { ...value };
    delete payload.isDefault;
    const currentDefault = rows.some(row => Number(row.is_default) === 1);
    let makeDefault = value.isDefault === true;
    if (!makeDefault) {
      if (existing && Number(existing.is_default) === 1)
        conflict('Promote another bank before removing the default bank.');
      // Repair a legacy state with banks but no default; never leave zero defaults.
      if (!currentDefault) makeDefault = true;
    }
    if (makeDefault) await conn.execute('UPDATE bank_accounts SET is_default=0 WHERE is_default=1');
    let resultId = id;
    if (id) {
      await conn.execute('UPDATE bank_accounts SET payload=?,is_default=? WHERE id=?', [JSON.stringify(payload), makeDefault ? 1 : 0, id]);
    } else {
      const [result] = await conn.execute<ResultSetHeader>('INSERT INTO bank_accounts (payload,is_default) VALUES (?,?)', [JSON.stringify(payload), makeDefault ? 1 : 0]);
      resultId = String(result.insertId);
    }
    return { ...payload, id: resultId!, isDefault: makeDefault };
  }));
}

/** Make a bank the default without rewriting its account details from a stale read. */
export async function setDefaultBank(id: string) {
  return handleBankWrite(() => withTransaction(async conn => {
    const locked = await lockBanks(conn);
    if (!locked.some(row => String(row.id) === id)) return null;
    await conn.execute('UPDATE bank_accounts SET is_default=0 WHERE is_default=1 AND id<>?', [id]);
    await conn.execute('UPDATE bank_accounts SET is_default=1 WHERE id=?', [id]);
    const [rows] = await conn.execute<BankRow[]>('SELECT id,payload,is_default FROM bank_accounts WHERE id=?', [id]);
    const row = rows[0];
    return row ? mapBank(row) : null;
  }));
}

/**
 * Historical-reference safeguard. P03 has no invoice tables yet; once any table
 * carries a `bank_account_id` reference (P06 issuance), deletion is blocked.
 * Table names come only from information_schema and are strictly validated.
 */
export async function hasBankReferences(conn: PoolConnection, id: string): Promise<boolean> {
  const [tables] = await conn.execute<RowDataPacket[]>(
    `SELECT TABLE_NAME AS tableName FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='bank_account_id' AND TABLE_NAME<>'bank_accounts'`);
  for (const table of tables) {
    const name = String(table.tableName);
    if (!/^[A-Za-z0-9_]+$/.test(name)) continue;
    const [refs] = await conn.execute<RowDataPacket[]>(`SELECT 1 AS found FROM \`${name}\` WHERE bank_account_id=? LIMIT 1`, [id]);
    if (refs.length > 0) return true;
  }
  return false;
}

export async function deleteBank(id: string) {
  return handleBankWrite(() => withTransaction(async conn => {
    const rows = await lockBanks(conn);
    const target = rows.find(row => String(row.id) === id);
    if (!target) return false;
    if (Number(target.is_default) === 1 && rows.length > 1)
      conflict('Promote another bank before deleting the default bank.');
    if (await hasBankReferences(conn, id))
      conflict('Bank account is referenced by issued documents and cannot be deleted.');
    await conn.execute('DELETE FROM bank_accounts WHERE id=?', [id]);
    return true;
  }));
}

export async function saveAsset(kind: 'logo' | 'signature', mime: string, bytes: Buffer) {
  return withTransaction(async conn => {
    const [result] = await conn.execute<ResultSetHeader>('INSERT INTO company_assets (kind,mime_type,bytes) VALUES (?,?,?)', [kind, mime, bytes]);
    return String(result.insertId);
  });
}

interface AssetRow extends RowDataPacket { mime_type: string; bytes: Buffer; kind: string }
export async function readAsset(id: string) {
  const conn = await pool.getConnection();
  try { const [rows] = await conn.execute<AssetRow[]>('SELECT mime_type,bytes,kind FROM company_assets WHERE id=?', [id]); return rows[0] ?? null; }
  finally { conn.release(); }
}

export async function verifyAssets(conn: PoolConnection, logoId: string | null, signatureId: string | null) {
  for (const [kind, id] of [['logo', logoId], ['signature', signatureId]] as const) {
    if (!id) continue;
    const [rows] = await conn.execute<RowDataPacket[]>('SELECT id FROM company_assets WHERE id=? AND kind=?', [id, kind]);
    if (rows.length !== 1) return false;
  }
  return true;
}
