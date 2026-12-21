import {
  loginRequestSchema,
  type ApiSuccessResponse,
  type AuthSessionInfo,
  type DemoAccount,
} from "@futeone/contracts";
import { Router } from "express";
import { getEnv } from "../../config/env.js";
import { getLogger } from "../../infrastructure/logger/logger.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireCsrf } from "../../middleware/csrf.js";
import { AppError } from "../../middleware/error-handler.js";
import { loginRateLimiter } from "../../middleware/rate-limit.js";
import {
  clearAuthCookies,
  getSessionInfoByToken,
  loginWithPassword,
  logoutSession,
  setAuthCookies,
} from "./auth.service.js";
import { DEMO_ACCOUNTS } from "./demo-accounts.js";

export const authRouter = Router();

authRouter.get("/auth/demo-accounts", (_req, res) => {
  const env = getEnv();
  if (env.nodeEnv !== "development") {
    throw new AppError(404, "NOT_FOUND", "The requested resource was not found.");
  }

  const accounts: DemoAccount[] = DEMO_ACCOUNTS.flatMap((account) => {
    const password = process.env[account.passwordEnvKey];
    if (!password) {
      return [];
    }
    return [
      {
        email: account.email,
        displayName: account.displayName,
        orgName: account.orgName,
        role: account.role,
        password,
      },
    ];
  });

  const payload: ApiSuccessResponse<DemoAccount[]> = {
    success: true,
    data: accounts,
  };
  res.status(200).json(payload);
});

authRouter.post("/auth/login", loginRateLimiter, async (req, res) => {
  const env = getEnv();
  const origin = req.header("origin");
  if (origin && !env.allowedOrigins.includes(origin)) {
    throw new AppError(403, "FORBIDDEN", "Cross-origin request blocked.");
  }

  const parsed = loginRequestSchema.parse(req.body);
  const { sessionInfo, rawSessionToken, csrfToken } = await loginWithPassword(parsed);

  setAuthCookies(res, rawSessionToken, csrfToken);

  getLogger().info(
    {
      event: "auth.login_succeeded",
      requestId: req.requestId,
      organisationId: sessionInfo.organisation.id,
      userId: sessionInfo.user.id,
      role: sessionInfo.user.role,
    },
    "User logged in",
  );

  const payload: ApiSuccessResponse<AuthSessionInfo> = {
    success: true,
    data: sessionInfo,
  };
  res.status(200).json(payload);
});

authRouter.post("/auth/logout", authenticate, requireCsrf, async (req, res) => {
  const env = getEnv();
  const rawToken = req.cookies?.[env.sessionCookieName] as string | undefined;

  await logoutSession({
    organisationId: req.auth?.organisationId,
    sessionId: req.auth?.sessionId,
    rawToken,
  });

  clearAuthCookies(res);

  getLogger().info(
    {
      event: "auth.logout_succeeded",
      requestId: req.requestId,
      organisationId: req.auth?.organisationId,
      userId: req.auth?.userId,
    },
    "User logged out",
  );

  res.status(200).json({ success: true, data: { loggedOut: true } });
});

authRouter.get("/auth/me", authenticate, async (req, res) => {
  const env = getEnv();
  const rawToken = req.cookies?.[env.sessionCookieName] as string | undefined;
  if (!rawToken) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const sessionInfo = await getSessionInfoByToken(rawToken);
  if (!sessionInfo) {
    clearAuthCookies(res);
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const payload: ApiSuccessResponse<AuthSessionInfo> = {
    success: true,
    data: sessionInfo,
  };
  res.status(200).json(payload);
});
