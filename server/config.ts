import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

export const PORT = Number(process.env.PORT ?? 3000);
export const DATABASE_PATH = path.resolve(root, process.env.DATABASE_PATH ?? "data/institut.db");
export const COOKIE_SECURE = process.env.COOKIE_SECURE === "true";
export const COOKIE_NAME = "sid";
export const SESSION_DAYS = 7;

fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });

// Keep JWT signing key from environment or in-memory fallback (never stored as plaintext secret on disk)
export const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString("hex");
