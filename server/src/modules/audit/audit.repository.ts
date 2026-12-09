import type { PoolConnection } from "mysql2/promise";

const actions = ["LOGIN_SUCCEEDED", "LOGIN_FAILED", "LOGOUT", "PASSWORD_CHANGED", "ADMIN_PROVISIONED"] as const;
export type AuthAuditAction = typeof actions[number];
export interface AuthAuditEvent {
  action: AuthAuditAction;
  actorUserId?: string;
  requestId?: string;
}

/** No arbitrary details, credentials, IPs or session IDs accepted or serialized. */
export async function insertAuthAudit(connection: PoolConnection, event: AuthAuditEvent): Promise<void> {
  if (!actions.includes(event.action)) throw new Error("Invalid audit action");
  const actor = event.actorUserId ?? null;
  if (actor !== null && (typeof actor !== "string" || !/^[1-9][0-9]{0,19}$/.test(actor) || BigInt(actor) > 18446744073709551615n)) {
    throw new Error("Invalid audit actor");
  }
  const requestId = event.requestId ?? null;
  if (requestId !== null && (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))) {
    throw new Error("Invalid audit request identifier");
  }
  await connection.execute(
    "INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, request_id, details) VALUES (?, ?, ?, ?, ?, NULL)",
    [actor, event.action, "AUTHENTICATION", actor, requestId]);
}
