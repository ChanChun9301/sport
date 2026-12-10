import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { DATABASE_PATH } from "./config";

const here = path.dirname(fileURLToPath(import.meta.url));

export const db = new Database(DATABASE_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));

export type Role = "admin" | "coach" | "player";

export function getRoles(userId: string): Role[] {
  return (db.prepare("SELECT role FROM user_roles WHERE user_id = ?").all(userId) as { role: Role }[]).map(
    (r) => r.role,
  );
}

export function preferredRole(roles: Role[]): Role | null {
  return roles.includes("admin") ? "admin" : roles.includes("coach") ? "coach" : roles.includes("player") ? "player" : null;
}

export function adminExists(): boolean {
  return !!db.prepare("SELECT 1 FROM user_roles WHERE role = 'admin' LIMIT 1").get();
}
