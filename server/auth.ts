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
  avatar_url: string | null;
  phone: string | null;
  faculty: string | null;
  department: string | null;
  team_name: string | null;
  bio: string | null;
  favorite_sport: string | null;
  created_at: string;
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

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers["x-forwarded-proto"] ?? "");
  const origin = String(req.headers.origin ?? "");
  return req.secure || xfProto.includes("https") || origin.startsWith("https://") || COOKIE_SECURE;
}

function setSession(req: Request, res: Response, userId: string, role?: Role): string {
  const token = jwt.sign(
    role ? { sub: userId, role } : { sub: userId },
    JWT_SECRET,
    { expiresIn: `${SESSION_DAYS}d` },
  );
  const isHttps = isHttpsRequest(req);
  const maxAgeSec = SESSION_DAYS * 24 * 3600;
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAgeSec}`,
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
  ];
  if (isHttps) {
    parts.push("Secure", "Partitioned");
  }
  res.append("Set-Cookie", parts.join("; "));
  return token;
}

function clearSession(req: Request, res: Response) {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
  ];
  if (isHttps) {
    parts.push("Secure", "Partitioned");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function makeGuestUser(): AuthedUser {
  return {
    id: "guest",
    username: "myhman",
    full_name: "Myhman ulanyjy",
    avatar_url: null,
    phone: null,
    faculty: "Myhman tertibi (diňe görmek)",
    department: null,
    team_name: null,
    bio: null,
    favorite_sport: null,
    created_at: new Date().toISOString(),
    roles: ["guest"],
  };
}

function loadUser(userId: string): AuthedUser | null {
  const row = db
    .prepare(
      `SELECT a.id, a.username, COALESCE(p.full_name, a.username) AS full_name,
              p.avatar_url, p.phone, p.faculty, p.department, p.team_name, p.bio, p.favorite_sport, a.created_at
       FROM auth_users a
       LEFT JOIN profiles p ON p.id = a.id
       WHERE a.id = ?`,
    )
    .get(userId) as Omit<AuthedUser, "roles"> | undefined;
  return row ? { ...row, roles: getRoles(row.id) } : null;
}

export function attachUser(req: Request, res: Response, next: NextFunction) {
  res.locals.user = null;
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const token = bearer || parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string; role?: string };
      if (payload.sub === "guest" && payload.role === "guest") {
        res.locals.user = makeGuestUser();
      } else {
        res.locals.user = loadUser(payload.sub);
      }
    } catch {
      res.locals.user = null;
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
  role: "admin" | "coach" | "player" | "auto";
  faculty?: string | null;
  department?: string | null;
  team_name?: string | null;
}): { id: string; role: "admin" | "coach" | "player" } {
  const id = crypto.randomUUID();
  const tx = db.transaction(() => {
    const role: "admin" | "coach" | "player" = !adminExists()
      ? "admin"
      : input.role === "auto"
        ? "player"
        : input.role;
    db.prepare("INSERT INTO auth_users (id, username, password_hash) VALUES (?, ?, ?)").run(
      id,
      input.username,
      input.password_hash,
    );
    db.prepare(
      "INSERT INTO profiles (id, full_name, username, faculty, department, team_name) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      input.full_name,
      input.username,
      input.faculty ?? null,
      input.department ?? null,
      input.team_name ?? null,
    );
    db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, ?)").run(id, role);
    return role;
  });
  const role = tx();
  emitChange("profiles");
  emitChange("user_roles");
  return { id, role };
}

const attempts = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 10;

function tooMany(key: string): boolean {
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
    user: {
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      avatar_url: u.avatar_url ?? null,
      phone: u.phone ?? null,
      faculty: u.faculty ?? null,
      department: u.department ?? null,
      team_name: u.team_name ?? null,
      bio: u.bio ?? null,
      favorite_sport: u.favorite_sport ?? null,
      created_at: u.created_at,
    },
    role: preferredRole(u.roles),
  });
});

// Public self-registration is disabled because users are added by Administrator
authRouter.post("/signup", (_req, res) => {
  return res.status(403).json({
    error: {
      message: "Täze ulanyjylary diňe Administrator goşup biler. Synap görmek üçin myhman hökmünde girip bilersiňiz.",
    },
  });
});

// Guest (read-only) sign-in
authRouter.post("/guest", (req, res) => {
  const token = setSession(req, res, "guest", "guest");
  res.json({ ok: true, token });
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
  const token = setSession(req, res, row.id);
  res.json({ ok: true, token });
});

authRouter.put("/profile", requireAuth, (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (u.roles.includes("guest")) {
    return res.status(403).json({ error: { message: "Myhman tertibinde profili üýtgedip bolmaýar." } });
  }
  const parsed = z
    .object({
      full_name: z.string().trim().min(1, "Ady we familiýasy gerek").max(120),
      avatar_url: z.string().trim().max(500).nullable().optional(),
      phone: z.string().trim().max(40).nullable().optional(),
      faculty: z.string().trim().max(120).nullable().optional(),
      department: z.string().trim().max(120).nullable().optional(),
      team_name: z.string().trim().max(120).nullable().optional(),
      bio: z.string().trim().max(600).nullable().optional(),
      favorite_sport: z.string().trim().max(50).nullable().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const d = parsed.data;
  db.prepare(
    `UPDATE profiles
     SET full_name = ?, avatar_url = ?, phone = ?, faculty = ?, department = ?, team_name = ?, bio = ?, favorite_sport = ?
     WHERE id = ?`,
  ).run(
    d.full_name,
    d.avatar_url || null,
    d.phone || null,
    d.faculty || null,
    d.department || null,
    d.team_name || null,
    d.bio || null,
    d.favorite_sport || null,
    u.id,
  );
  emitChange("profiles");
  res.json({ ok: true, user: loadUser(u.id) });
});

authRouter.post("/change-password", requireAuth, async (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (u.roles.includes("guest")) {
    return res.status(403).json({ error: { message: "Myhman tertibinde parol üýtgedip bolmaýar." } });
  }
  const parsed = z
    .object({
      current_password: z.string().min(1, "Häzirki paroly giriziň"),
      new_password: passwordSchema,
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const row = db.prepare("SELECT password_hash FROM auth_users WHERE id = ?").get(u.id) as
    | { password_hash: string }
    | undefined;
  if (!row || !(await bcrypt.compare(parsed.data.current_password, row.password_hash))) {
    return res.status(400).json({ error: { message: "Häzirki parol nädogry." } });
  }
  const hash = await bcrypt.hash(parsed.data.new_password, 10);
  db.prepare("UPDATE auth_users SET password_hash = ? WHERE id = ?").run(hash, u.id);
  res.json({ ok: true });
});

authRouter.post("/logout", (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});
