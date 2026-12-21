"use client";

import type { AuthSessionInfo, Permission } from "@futeone/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ApiClientError, UNAUTHORIZED_EVENT, apiRequest } from "@/lib/api-client";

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
  const handlingExpiredRef = useRef(false);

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

  useEffect(() => {
    const onUnauthorized = () => {
      if (handlingExpiredRef.current) {
        return;
      }
      handlingExpiredRef.current = true;
      setSession(null);
      toast.error("Your session ended. Please sign in again.");
      setTimeout(() => {
        handlingExpiredRef.current = false;
      }, 1500);
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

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
