import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { COOKIE_NAME, COOKIE_SECURE, JWT_SECRET, SESSION_DAYS } from "./config";
import { adminExists, db, getRoles, preferredRole, type Role } from "./db";
import { emitChange } from "./events";

export interface AuthedUser {
  id: string;
  username: string;
  full_name: string;
  roles: Role[];
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.-]{3,32}$/, "Ulanyjy ady: 3-32 simwol, diňe latyn harplary, sanlar, _ . -");
export const passwordSchema = z
  .string()
  .min(6, "Parol iň azyndan 6 simwol")
  .max(72, "Parol iň köp 72 simwol");

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSession(res: Response, userId: string) {
  const token = jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: `${SESSION_DAYS}d` });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE,
    maxAge: SESSION_DAYS * 24 * 3600 * 1000,
    path: "/",
  });
}

function loadUser(userId: string): AuthedUser | null {
  const row = db
    .prepare(
      `SELECT a.id, a.username, COALESCE(p.full_name, a.username) AS full_name
         FROM auth_users a LEFT JOIN profiles p ON p.id = a.id WHERE a.id = ?`,
    )
    .get(userId) as Omit<AuthedUser, "roles"> | undefined;
  return row ? { ...row, roles: getRoles(row.id) } : null;
}

/** Cookie-den ulanyjyny okap res.locals.user-e goýýar (bolmasa null). */
export function attachUser(req: Request, res: Response, next: NextFunction) {
  res.locals.user = null;
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      res.locals.user = loadUser(payload.sub);
    } catch {
      /* ýaramsyz token */
    }
  }
  next();
}

export function requireAuth(_req: Request, res: Response, next: NextFunction) {
  if (!res.locals.user) return res.status(401).json({ data: null, error: { message: "Unauthorized" } });
  next();
}

export function createUserWithRole(input: {
  username: string;
  full_name: string;
  password_hash: string;
  role: Role | "auto";
}): { id: string; role: Role } {
  const id = crypto.randomUUID();
  const tx = db.transaction(() => {
    // Ilkinji ulanyjy (admin ýok bolsa) awtomatiki admin bolýar.
    const role: Role = !adminExists() ? "admin" : input.role === "auto" ? "player" : input.role;
    db.prepare("INSERT INTO auth_users (id, username, password_hash) VALUES (?, ?, ?)").run(
      id,
      input.username,
      input.password_hash,
    );
    db.prepare("INSERT INTO profiles (id, full_name, username) VALUES (?, ?, ?)").run(
      id,
      input.full_name,
      input.username,
    );
    db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, ?)").run(id, role);
    return role;
  });
  const role = tx();
  emitChange("profiles");
  emitChange("user_roles");
  return { id, role };
}

// ---- brute-force goragy (ýadyda) ----
const attempts = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 10;
function tooMany(key: string) {
  const a = attempts.get(key);
  if (!a) return false;
  if (Date.now() - a.first > WINDOW) {
    attempts.delete(key);
    return false;
  }
  return a.n >= MAX_FAILS;
}
function fail(key: string) {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW) attempts.set(key, { n: 1, first: Date.now() });
  else a.n++;
}

const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

export const authRouter = Router();

authRouter.get("/me", (_req, res) => {
  const u = res.locals.user as AuthedUser | null;
  if (!u) return res.json({ user: null, role: null });
  res.json({
    user: { id: u.id, username: u.username, full_name: u.full_name },
    role: preferredRole(u.roles),
  });
});

authRouter.post("/signup", async (req, res) => {
  const parsed = z
    .object({
      username: usernameSchema,
      full_name: z.string().trim().max(120).default(""),
      password: passwordSchema,
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const { username, password } = parsed.data;
  const full_name = parsed.data.full_name || username;

  const exists = db.prepare("SELECT 1 FROM auth_users WHERE lower(username) = ?").get(username);
  if (exists) return res.status(409).json({ error: { message: "Bu ulanyjy ady eýýäm bar." } });

  const password_hash = await bcrypt.hash(password, 10);
  try {
    const { id } = createUserWithRole({ username, full_name, password_hash, role: "auto" });
    setSession(res, id);
    res.json({ ok: true });
  } catch (e: any) {
    if (String(e?.message).includes("UNIQUE")) {
      return res.status(409).json({ error: { message: "Bu ulanyjy ady eýýäm bar." } });
    }
    throw e;
  }
});

authRouter.post("/login", async (req, res) => {
  const parsed = z.object({ username: z.string().trim().toLowerCase(), password: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry sorag" } });
  const { username, password } = parsed.data;

  const key = `${req.ip}|${username}`;
  if (tooMany(key)) {
    return res.status(429).json({ error: { message: "Gaty köp synanyşyk. 15 minutdan soň gaýtadan synanyşyň." } });
  }

  const row = db
    .prepare("SELECT id, password_hash FROM auth_users WHERE lower(username) = ?")
    .get(username) as { id: string; password_hash: string } | undefined;
  const ok = await bcrypt.compare(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) {
    fail(key);
    return res.status(401).json({ error: { message: "Ulanyjy ady ýa-da parol nädogry." } });
  }
  attempts.delete(key);
  setSession(res, row.id);
  res.json({ ok: true });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});
