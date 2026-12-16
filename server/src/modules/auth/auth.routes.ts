import { Router } from "express";

import {
  getCsrfToken,
  login,
  me,
  logout,
  changePassword,
} from "./auth.controller.js";

import { authLoginRateLimiter } from "./auth-rate-limit.js";

const authRouter = Router();

authRouter.get("/csrf-token", getCsrfToken);

authRouter.post("/login", authLoginRateLimiter, login);

authRouter.get("/me", me);

authRouter.post("/logout", logout);

authRouter.post("/change-password", changePassword);

export default authRouter;
