import { Router, type RequestHandler } from "express";
import type { ZodType } from "zod";
import { ERROR_CODES } from "../../constants/error-codes.js";
import { AppError } from "../../utils/app-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { csrfProtection } from "../../middleware/csrf.js";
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
const csrf = csrfProtection();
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
