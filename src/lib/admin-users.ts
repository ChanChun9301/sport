import { apiFetch } from "./session-token";

export type CreateUserInput = {
  username: string;
  full_name: string;
  password: string;
  role: "admin" | "coach" | "player";
  faculty?: string | null;
  department?: string | null;
  team_name?: string | null;
};

export type UpdateUserInput = {
  full_name?: string;
  faculty?: string | null;
  department?: string | null;
  team_name?: string | null;
  role?: "admin" | "coach" | "player";
  password?: string;
};

async function request<T>(url: string, init: RequestInit): Promise<T> {
  const res = await apiFetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  return body as T;
}

export const adminCreateUser = (input: CreateUserInput) =>
  request<{ id: string; username: string }>("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const adminUpdateUser = (id: string, input: UpdateUserInput) =>
  request<{ ok: true }>(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const adminDeleteUser = (id: string) =>
  request<{ ok: true }>(`/api/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
