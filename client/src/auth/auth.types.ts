import type {
  AuthUser,
  ChangePasswordRequest,
  LoginRequest,
} from "../api/auth.schemas";

export type AuthState =
  | {
      status: "initializing";
      user: null;
    }
  | {
      status: "authenticated";
      user: AuthUser;
    }
  | {
      status: "unauthenticated";
      user: null;
    }
  | {
      status: "unavailable";
      user: null;
    };

export type AuthOperation =
  "restore" | "login" | "logout" | "change-password" | "refresh";

export interface AuthContextValue {
  state: AuthState;
  operation: AuthOperation | null;
  restoreSession: () => Promise<void>;
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (credentials: ChangePasswordRequest) => Promise<void>;
  refreshCsrfToken: () => Promise<void>;
  invalidateSession: () => Promise<void>;
}
