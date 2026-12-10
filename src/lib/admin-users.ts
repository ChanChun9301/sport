export type CreateUserInput = {
  username: string;
  full_name: string;
  password: string;
  role: "admin" | "coach" | "player";
};

async function request<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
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

export const adminDeleteUser = (id: string) =>
  request<{ ok: true }>(`/api/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
