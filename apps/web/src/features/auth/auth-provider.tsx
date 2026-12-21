"use client";

import type { AuthSessionInfo, Permission } from "@briefline/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiClientError, apiRequest } from "@/lib/api-client";

interface AuthContextValue {
  session: AuthSessionInfo | null;
  loading: boolean;
  refresh: () => Promise<AuthSessionInfo | null>;
  setSession: (next: AuthSessionInfo | null) => void;
  logout: () => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiRequest<AuthSessionInfo>("/auth/me");
      setSession(data);
      return data;
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        setSession(null);
        return null;
      }
      setSession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      setSession(null);
    }
  }, []);

  const can = useCallback(
    (permission: Permission) => session?.permissions.includes(permission) ?? false,
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ session, loading, refresh, setSession, logout, can }),
    [session, loading, refresh, logout, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
