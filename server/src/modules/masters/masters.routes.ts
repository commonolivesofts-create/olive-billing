import { timingSafeEqual } from "node:crypto";
import { Router, type RequestHandler } from "express";
import type { ZodType } from "zod";
import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { findAuthUserById } from "../auth/user.repository.js";
import { customerSchema, serviceSchema, taxRateSchema, listSchema, masterId, statusSchema } from "./masters.schemas.js";
import { listMasters, getMaster, saveMaster, changeMasterStatus, type MasterKind, type MasterInput } from "./masters.repository.js";

const router = Router();
const authenticated: RequestHandler = async (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  const id = req.session.userId;
  if (!id || !(await findAuthUserById(id))?.isActive)
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Authentication required.");
  next();
};
const csrf: RequestHandler = (req, _res, next) => {
  const expected = Buffer.from(req.session.csrfToken ?? "");
  const supplied = Buffer.from(req.get("X-CSRF-Token") ?? "");
  if (!expected.length || expected.length !== supplied.length || !timingSafeEqual(expected, supplied))
    throw new AppError(403, ERROR_CODES.CSRF_INVALID, "Invalid CSRF token.");
  // Existing architecture uses relative same-origin requests. Reject browser cross-site writes.
  if (req.get("Sec-Fetch-Site") === "cross-site")
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "Cross-site request rejected.");
  const originHeader = req.get("Origin");
  const refererHeader = req.get("Referer");
  if (originHeader || refererHeader) {
    const allowed = new Set<string>();
    if (process.env.NODE_ENV !== "production") {
      allowed.add("http://localhost:5173");
      allowed.add("http://127.0.0.1:5173");
    }
    try {
      if (process.env.APP_ORIGIN?.trim()) allowed.add(new URL(process.env.APP_ORIGIN).origin);
      const origin = new URL(originHeader ?? refererHeader!).origin;
      if (!allowed.has(origin)) throw new Error("Untrusted origin");
    } catch {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, "Untrusted request origin.");
    }
  }
  if (!req.is("application/json"))
    throw new AppError(415, ERROR_CODES.BAD_REQUEST, "JSON request body required.");
  next();
};
function validate<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, "Validation failed",
    result.error.issues.map(issue => ({ field: issue.path.join(".") || "request", message: issue.message })));
  return result.data;
}

router.use(authenticated);
const schemas: ReadonlyArray<[MasterKind, ZodType<MasterInput>]> = [
  ["customers", customerSchema], ["services", serviceSchema], ["tax-rates", taxRateSchema],
];
for (const [kind, schema] of schemas) {
  const path = "/" + kind;
  router.get(path, async (req, res) => {
    const result = await listMasters(kind, validate(listSchema, req.query));
    res.status(200).json({ success: true, message: "Master records retrieved.", ...result, requestId: res.locals.requestId });
  });
  router.get(path + "/:id", async (req, res) => {
    const record = await getMaster(kind, validate(masterId, req.params.id));
    sendSuccess(res, 200, "Master record retrieved.", record, res.locals.requestId);
  });
  router.post(path, csrf, async (req, res) => {
    const record = await saveMaster(kind, validate(schema, req.body), { actorUserId: req.session.userId!, requestId: res.locals.requestId });
    sendSuccess(res, 201, "Master record created.", record, res.locals.requestId);
  });
  router.put(path + "/:id", csrf, async (req, res) => {
    const record = await saveMaster(kind, validate(schema, req.body), { actorUserId: req.session.userId!, requestId: res.locals.requestId }, validate(masterId, req.params.id));
    sendSuccess(res, 200, "Master record updated.", record, res.locals.requestId);
  });
  router.patch(path + "/:id/status", csrf, async (req, res) => {
    const { active } = validate(statusSchema, req.body);
    const record = await changeMasterStatus(kind, validate(masterId, req.params.id), active, { actorUserId: req.session.userId!, requestId: res.locals.requestId });
    sendSuccess(res, 200, "Master status updated.", record, res.locals.requestId);
  });
}
export default router;
