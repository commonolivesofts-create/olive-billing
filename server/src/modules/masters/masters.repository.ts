import { randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { withTransaction } from "../../database/transaction.js";
import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";
import type { CustomerInput, ServiceInput, TaxRateInput, ListQuery } from "./masters.schemas.js";

export type MasterKind = "customers" | "services" | "tax-rates";
export type MasterInput = CustomerInput | ServiceInput | TaxRateInput;
export interface AuditContext { actorUserId: string; requestId: string }

// All SQL identifiers are declared here, never supplied directly by requests.
const configs = {
  customers: {
    table: "customers", entity: "CUSTOMER",
    fields: { name: "name", contact: "contact_name", email: "email", phone: "phone", address: "billing_address", country: "country_code", state: "state_code", pin: "postal_code", gstin: "gstin", gstType: "gst_type", currency: "currency", dueDays: "due_days" },
    extra: "customer_code AS customerCode",
    search: ["name", "customer_code", "contact_name", "email", "phone", "gstin"],
    sorts: { code: "customer_code" },
  },
  services: {
    table: "services", entity: "SERVICE",
    fields: { code: "code", name: "name", description: "description", category: "category", sac: "sac_code", unit: "unit", rate: "default_rate", currency: "currency", taxRateId: "tax_rate_id" },
    extra: "",
    search: ["name", "code", "description", "sac_code", "category"],
    sorts: { code: "code" },
  },
  "tax-rates": {
    table: "tax_rates", entity: "TAX_RATE",
    fields: { name: "name", treatment: "treatment", gstPercent: "rate_percent", effectiveFrom: "effective_from", effectiveTo: "effective_to" },
    extra: "",
    search: ["name", "treatment"],
    sorts: { effectiveFrom: "effective_from" },
  },
} as const;

function selectColumns(kind: MasterKind): string {
  const config = configs[kind];
  return ["CAST(id AS CHAR) AS id", ...Object.entries(config.fields).map(([key, column]) =>
    `${key === "taxRateId" ? `CAST(${column} AS CHAR)` : column} AS ${key}`),
    config.extra, "is_active AS active", "created_at AS createdAt", "updated_at AS updatedAt"].filter(Boolean).join(", ");
}

function mapRow(row: RowDataPacket) {
  return { ...row, active: Number(row.active) === 1,
    createdAt: String(row.createdAt).replace(" ", "T") + "Z",
    updatedAt: String(row.updatedAt).replace(" ", "T") + "Z" };
}

async function find(conn: PoolConnection, kind: MasterKind, id: string, lock = false) {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT ${selectColumns(kind)} FROM ${configs[kind].table} WHERE id = ?${lock ? " FOR UPDATE" : ""}`, [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}
function missing(): never {
  throw new AppError(404, ERROR_CODES.NOT_FOUND, "Master record not found.");
}
function conflict(message: string): never {
  throw new AppError(409, ERROR_CODES.INVALID_STATUS, message);
}

export function sortColumn(kind: MasterKind, sort: ListQuery["sortBy"]): string {
  const common: Record<string, string> = { name: "name", id: "id", createdAt: "created_at", updatedAt: "updated_at" };
  const special: Record<string, string> = configs[kind].sorts;
  const column = Object.hasOwn(common, sort) ? common[sort] : Object.hasOwn(special, sort) ? special[sort] : undefined;
  if (!column) throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "Invalid sort field.", [{ field: "sortBy", message: "Sort field is not supported for this master." }]);
  return column;
}

export async function listMasters(kind: MasterKind, query: ListQuery) {
  const config = configs[kind];
  const orderColumn = sortColumn(kind, query.sortBy);
  const conditions: string[] = [];
  const params: Array<string | number> = [];
  if (query.status !== "all") { conditions.push("is_active = ?"); params.push(query.status === "active" ? 1 : 0); }
  if (query.search) {
    const pattern = "%" + query.search.replace(/[!%_]/g, char => "!" + char) + "%";
    conditions.push("(" + config.search.map(column => `${column} LIKE ? ESCAPE '!'`).join(" OR ") + ")");
    params.push(...config.search.map(() => pattern));
  }
  const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
  const direction = query.sortOrder === "desc" ? "DESC" : "ASC";
  return withTransaction(async conn => {
    const [count] = await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ${config.table}${where}`, params);
    const totalRecords = Number(count[0].total);
    const totalPages = Math.ceil(totalRecords / query.limit);
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT ${selectColumns(kind)} FROM ${config.table}${where} ORDER BY ${config.table}.${orderColumn} ${direction}, ${config.table}.id ASC LIMIT ? OFFSET ?`,
      [...params, query.limit, (query.page - 1) * query.limit]);
    return { data: rows.map(mapRow), meta: { pagination: { page: query.page, limit: query.limit, totalRecords, totalPages, hasNextPage: query.page < totalPages, hasPreviousPage: query.page > 1 && totalPages > 0 } } };
  });
}

export async function getMaster(kind: MasterKind, id: string) {
  return withTransaction(async conn => {
    const row = await find(conn, kind, id);
    return row ?? missing();
  });
}

async function validateTaxReference(conn: PoolConnection, value: string | null, active: boolean) {
  if (value === null) return;
  const [rows] = await conn.execute<RowDataPacket[]>("SELECT is_active FROM tax_rates WHERE id = ? FOR UPDATE", [value]);
  if (!rows.length || (active && Number(rows[0].is_active) !== 1))
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "An active tax rate is required for this selection.", [{ field: "taxRateId", message: "Select an existing eligible tax rate." }]);
}

async function audit(conn: PoolConnection, kind: MasterKind, id: string, action: "MASTER_CREATED" | "MASTER_UPDATED" | "MASTER_ACTIVATED" | "MASTER_DEACTIVATED", context: AuditContext) {
  await conn.execute("INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, request_id, details) VALUES (?, ?, ?, ?, ?, NULL)",
    [context.actorUserId, action, configs[kind].entity, id, context.requestId]);
}

async function handleWrite<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); }
  catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "ER_DUP_ENTRY") throw new AppError(409, ERROR_CODES.DUPLICATE_RECORD, "A master with this code or name already exists.");
    if (code === "ER_LOCK_DEADLOCK" || code === "ER_LOCK_WAIT_TIMEOUT")
      throw new AppError(409, ERROR_CODES.INVALID_STATUS, "Concurrent update conflict. Refresh and try again.");
    throw error;
  }
}

export async function saveMaster(kind: MasterKind, input: MasterInput, context: AuditContext, id?: string) {
  return handleWrite(() => withTransaction(async conn => {
    const config = configs[kind];
    const existing = id ? await find(conn, kind, id, true) : null;
    if (id && !existing) missing();
    if (kind === "services") await validateTaxReference(conn, (input as ServiceInput).taxRateId, existing?.active ?? true);
    const fields = Object.entries(config.fields);
    const values = fields.map(([key]) => (input as unknown as Record<string, string | number | null>)[key]);
    let resultId: string;
    if (id) {
      await conn.execute(`UPDATE ${config.table} SET ${fields.map(([, column]) => column + " = ?").join(", ")} WHERE id = ?`, [...values, id]);
      resultId = id;
    } else {
      const columns: string[] = fields.map(([, column]) => column);
      if (kind === "customers") { columns.push("customer_code"); values.push("CUS-" + randomUUID().toUpperCase()); }
      await conn.execute(`INSERT INTO ${config.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, values);
      const [ids] = await conn.execute<RowDataPacket[]>("SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id");
      resultId = String(ids[0].id);
    }
    await audit(conn, kind, resultId, id ? "MASTER_UPDATED" : "MASTER_CREATED", context);
    return (await find(conn, kind, resultId)) ?? missing();
  }));
}

export async function changeMasterStatus(kind: MasterKind, id: string, active: boolean, context: AuditContext) {
  return handleWrite(() => withTransaction(async conn => {
    const row = await find(conn, kind, id, true);
    if (!row) missing();
    if (row.active === active) return row;
    if (kind === "services" && active) {
      // Read the reference by ID while keeping the service row locked.
      const [refs] = await conn.execute<RowDataPacket[]>("SELECT CAST(tax_rate_id AS CHAR) AS taxRateId FROM services WHERE id = ?", [id]);
      await validateTaxReference(conn, refs[0].taxRateId, true);
    }
    if (kind === "tax-rates" && !active) {
      const [used] = await conn.execute<RowDataPacket[]>("SELECT id FROM services WHERE tax_rate_id = ? AND is_active = 1 LIMIT 1 FOR UPDATE", [id]);
      if (used.length) conflict("Deactivate or change the tax rate on active services first.");
    }
    await conn.execute(`UPDATE ${configs[kind].table} SET is_active = ? WHERE id = ?`, [active ? 1 : 0, id]);
    await audit(conn, kind, id, active ? "MASTER_ACTIVATED" : "MASTER_DEACTIVATED", context);
    return (await find(conn, kind, id)) ?? missing();
  }));
}
