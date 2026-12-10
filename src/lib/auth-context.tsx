import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type AppRole = "admin" | "coach" | "player";

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
}
export interface AuthSession {
  user: AuthUser;
}

interface AuthState {
  session: AuthSession | null;
  user: AuthUser | null;
  role: AppRole | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<{ error?: string }>;
  signUp: (input: { username: string; password: string; full_name: string }) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  role: null,
  loading: true,
  signIn: async () => ({}),
  signUp: async () => ({}),
  signOut: async () => {},
  refresh: async () => {},
});

async function post(url: string, body?: unknown): Promise<{ error?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    if (res.ok) return {};
    const data = await res.json().catch(() => null);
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
      const res = await fetch("/api/auth/me", { credentials: "same-origin" });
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
      setUser(null);
      setRole(null);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [refresh]);

  const signIn: AuthState["signIn"] = async (username, password) => {
    const r = await post("/api/auth/login", { username, password });
    if (!r.error) await refresh();
    return r;
  };
  const signUp: AuthState["signUp"] = async (input) => {
    const r = await post("/api/auth/signup", input);
    if (!r.error) await refresh();
    return r;
  };
  const signOut = async () => {
    await post("/api/auth/logout");
    setUser(null);
    setRole(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session: user ? { user } : null,
        user,
        role,
        loading,
        signIn,
        signUp,
        signOut,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
