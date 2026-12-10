import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();

export const PORT = Number(process.env.PORT ?? 3001);
export const DATABASE_PATH = path.resolve(root, process.env.DATABASE_PATH ?? "data/institut.db");
export const COOKIE_SECURE = process.env.COOKIE_SECURE === "true";
export const COOKIE_NAME = "sid";
export const SESSION_DAYS = 7;

fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });

function loadJwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  // JWT_SECRET berilmedik bolsa, bir gezek döredip faýla ýazýarys (restartda sessiýalar saklanar).
  const file = path.join(path.dirname(DATABASE_PATH), "jwt.secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  const secret = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const JWT_SECRET = loadJwtSecret();
