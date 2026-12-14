import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch, setSessionToken } from "./session-token";

export type AppRole = "admin" | "coach" | "player" | "guest";

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  faculty: string | null;
  department: string | null;
  team_name: string | null;
  bio: string | null;
  favorite_sport: string | null;
  created_at?: string;
}

export interface AuthSession {
  user: AuthUser;
}

export interface ProfileUpdateInput {
  full_name: string;
  avatar_url?: string | null;
  phone?: string | null;
  faculty?: string | null;
  department?: string | null;
  team_name?: string | null;
  bio?: string | null;
  favorite_sport?: string | null;
}

interface AuthState {
  session: AuthSession | null;
  user: AuthUser | null;
  role: AppRole | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<{ error?: string }>;
  signInAsGuest: () => Promise<{ error?: string }>;
  signUp: (input: { username: string; password: string; full_name: string }) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  updateProfile: (input: ProfileUpdateInput) => Promise<{ error?: string }>;
  changePassword: (input: { current_password: string; new_password: string }) => Promise<{ error?: string }>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  role: null,
  loading: true,
  signIn: async () => ({}),
  signInAsGuest: async () => ({}),
  signUp: async () => ({}),
  signOut: async () => {},
  updateProfile: async () => ({}),
  changePassword: async () => ({}),
  refresh: async () => {},
});

async function requestJson(
  url: string,
  method: "POST" | "PUT",
  body?: unknown,
): Promise<{ error?: string; token?: string }> {
  try {
    const res = await apiFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return { token: data?.token };
    return { error: data?.error?.message ?? `HTTP ${res.status}` };
  } catch (e: any) {
    return { error: e?.message ?? "Tor ýalňyşlygy" };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch("/api/auth/me");
      const data = await res.json();
      setUser(data.user ?? null);
      setRole(data.role ?? null);
    } catch {
      setUser(null);
      setRole(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onExpired = () => {
      setSessionToken(null);
      setUser(null);
      setRole(null);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [refresh]);

  const signIn: AuthState["signIn"] = async (username, password) => {
    const r = await requestJson("/api/auth/login", "POST", { username, password });
    if (!r.error) {
      if (r.token) setSessionToken(r.token);
      await refresh();
    }
    return { error: r.error };
  };

  const signInAsGuest: AuthState["signInAsGuest"] = async () => {
    const r = await requestJson("/api/auth/guest", "POST");
    if (!r.error) {
      if (r.token) setSessionToken(r.token);
      await refresh();
    }
    return { error: r.error };
  };

  const signUp: AuthState["signUp"] = async (input) => {
    const r = await requestJson("/api/auth/signup", "POST", input);
    if (!r.error) {
      if (r.token) setSessionToken(r.token);
      await refresh();
    }
    return { error: r.error };
  };

  const signOut = async () => {
    await requestJson("/api/auth/logout", "POST");
    setSessionToken(null);
    setUser(null);
    setRole(null);
  };

  const updateProfile: AuthState["updateProfile"] = async (input) => {
    const r = await requestJson("/api/auth/profile", "PUT", input);
    if (!r.error) await refresh();
    return { error: r.error };
  };

  const changePassword: AuthState["changePassword"] = async (input) => {
    const r = await requestJson("/api/auth/change-password", "POST", input);
    return { error: r.error };
  };

  return (
    <AuthContext.Provider
      value={{
        session: user ? { user } : null,
        user,
        role,
        loading,
        signIn,
        signInAsGuest,
        signUp,
        signOut,
        updateProfile,
        changePassword,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
