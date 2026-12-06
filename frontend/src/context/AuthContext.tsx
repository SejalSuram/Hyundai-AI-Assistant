import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "@/services/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("hyundai_ai_token")
  );
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem("hyundai_ai_user");
    if (!saved) return null;
    try {
      return JSON.parse(saved) as User;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(Boolean(token));

  const logout = useCallback(() => {
    localStorage.removeItem("hyundai_ai_token");
    localStorage.removeItem("hyundai_ai_user");
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => logout();
    window.addEventListener("hyundai-auth-expired", handleExpired);
    return () => window.removeEventListener("hyundai-auth-expired", handleExpired);
  }, [logout]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let mounted = true;
    authApi
      .me()
      .then((u) => {
        if (!mounted) return;
        setUser(u);
        localStorage.setItem("hyundai_ai_user", JSON.stringify(u));
      })
      .catch(() => {
        if (!mounted) return;
        logout();
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [token, logout]);

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    localStorage.setItem("hyundai_ai_token", res.access_token);
    localStorage.setItem("hyundai_ai_user", JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await authApi.register(name, email, password);
    localStorage.setItem("hyundai_ai_token", res.access_token);
    localStorage.setItem("hyundai_ai_user", JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
