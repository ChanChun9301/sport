import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";

/**
 * Umumy sorag API-sy (Supabase PostgREST-iň ulanylýan bölegi) + RLS düzgünleri.
 * Ähli identifikatorlar shemadan barlanýar, bahalar parametr hökmünde berilýär.
 */

const TABLES = [
  "profiles",
  "user_roles",
  "teams",
  "team_players",
  "individual_registrations",
  "matches",
  "venues",
  "app_settings",
] as const;
type Table = (typeof TABLES)[number];

const JSON_COLS: Partial<Record<Table, string[]>> = { matches: ["details"] };
const BOOL_COLS: Partial<Record<Table, string[]>> = { venues: ["active"] };
// Ýazylýan sütünlerden çykarylýanlar (awtomatiki ýa-da üýtgedilmeýän)
const PROTECTED_COLS = new Set(["id", "created_at", "updated_at", "created_by", "registered_by"]);
const OWNER_COL: Partial<Record<Table, string>> = {
  teams: "created_by",
  matches: "created_by",
  individual_registrations: "registered_by",
};

const columns = new Map<Table, Set<string>>();
for (const t of TABLES) {
  const info = db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[];
  columns.set(t, new Set(info.map((c) => c.name)));
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const forbidden = () => new HttpError(403, "Bu amal üçin rugsat ýok.");

type Scope = { sql: string; params: unknown[] } | "all" | null;
const isAdmin = (u: AuthedUser) => u.roles.includes("admin");
const isStaff = (u: AuthedUser) => isAdmin(u) || u.roles.includes("coach");
const ownsTeam = (u: AuthedUser, teamId: unknown) =>
  typeof teamId === "string" &&
  !!db.prepare("SELECT 1 FROM teams WHERE id = ? AND (coach_id = ? OR created_by = ?)").get(teamId, u.id, u.id);

type Op = "select" | "insert" | "update" | "delete";

/** Setir derejesindäki ruhsat (Postgres RLS USING). null = gadagan. */
function rowScope(t: Table, op: "select" | "update" | "delete", u: AuthedUser): Scope {
  switch (t) {
    case "profiles":
      if (op === "select") return "all";
      return op === "update" ? { sql: `"id" = ?`, params: [u.id] } : null;
    case "user_roles":
      if (isAdmin(u)) return "all";
      return op === "select" ? { sql: `"user_id" = ?`, params: [u.id] } : null;
    case "teams":
      if (op === "select" || isAdmin(u)) return "all";
      return { sql: `("coach_id" = ? OR "created_by" = ?)`, params: [u.id, u.id] };
    case "team_players":
      if (op === "select" || isAdmin(u)) return "all";
      return {
        sql: `"team_id" IN (SELECT id FROM teams WHERE coach_id = ? OR created_by = ?)`,
        params: [u.id, u.id],
      };
    case "individual_registrations":
      if (op === "select" || isAdmin(u)) return "all";
      return { sql: `"registered_by" = ?`, params: [u.id] };
    case "matches":
      return op === "select" || isStaff(u) ? "all" : null;
    case "venues":
    case "app_settings":
      return op === "select" || isAdmin(u) ? "all" : null;
  }
}

/** Täze setir goşmak ruhsaty (WITH CHECK). */
function canInsert(t: Table, u: AuthedUser, row: Record<string, unknown>): boolean {
  switch (t) {
    case "profiles":
      return false;
    case "teams":
    case "matches":
      return isStaff(u);
    case "team_players":
      return isAdmin(u) || ownsTeam(u, row.team_id);
    case "individual_registrations":
      return isStaff(u) || row.player_user_id === u.id;
    case "user_roles":
    case "venues":
    case "app_settings":
      return isAdmin(u);
  }
}

function coerce(t: Table, col: string, v: unknown): unknown {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (JSON_COLS[t]?.includes(col)) return typeof v === "string" ? v : JSON.stringify(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object") throw new HttpError(400, `"${col}" üçin nädogry baha.`);
  return v;
}

function outRow(t: Table, row: Record<string, unknown>) {
  for (const c of JSON_COLS[t] ?? []) {
    if (typeof row[c] === "string") {
      try {
        row[c] = JSON.parse(row[c] as string);
      } catch {
        row[c] = {};
      }
    }
  }
  for (const c of BOOL_COLS[t] ?? []) if (c in row) row[c] = !!row[c];
  return row;
}

function friendlyError(e: any): HttpError {
  if (e instanceof HttpError) return e;
  const msg = String(e?.message ?? e);
  if (msg.includes("UNIQUE")) return new HttpError(409, "Bu maglumat eýýäm bar.");
  if (msg.includes("FOREIGN KEY")) return new HttpError(409, "Baglanşykly ýazgy tapylmady ýa-da ulanylýar.");
  if (msg.includes("NOT NULL")) return new HttpError(400, "Hökmany meýdan boş: " + msg.split(": ").pop());
  if (msg.includes("CHECK")) return new HttpError(400, "Nädogry baha berildi.");
  console.error(e);
  return new HttpError(500, "Serwer ýalňyşlygy.");
}

const Body = z.object({
  table: z.enum(TABLES),
  op: z.enum(["select", "insert", "update", "delete"]),
  columns: z.string().max(500).optional(),
  filters: z.array(z.object({ col: z.string(), val: z.union([z.string(), z.number(), z.boolean(), z.null()]) })).default([]),
  or: z.string().max(1000).optional(),
  order: z.array(z.object({ col: z.string(), ascending: z.boolean().default(true) })).default([]),
  limit: z.number().int().positive().max(10000).optional(),
  values: z.union([z.record(z.unknown()), z.array(z.record(z.unknown()))]).optional(),
  returning: z.boolean().default(false),
  single: z.enum(["maybe", "one"]).optional(),
});

export const queryRouter = Router();
queryRouter.use(requireAuth);

queryRouter.post("/", (req, res) => {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ data: null, error: { message: "Nädogry sorag." } });
  const q = parsed.data;
  const t = q.table as Table;
  const user = res.locals.user as AuthedUser;
  const cols = columns.get(t)!;
  const checkCol = (c: string) => {
    if (!cols.has(c)) throw new HttpError(400, `"${c}" sütüni ${t} tablisasynda ýok.`);
    return `"${c}"`;
  };

  try {
    // ---- WHERE (filters + or + RLS scope) ----
    const where: string[] = [];
    const params: unknown[] = [];
    for (const f of q.filters) {
      const v = coerce(t, f.col, f.val);
      where.push(v === null ? `${checkCol(f.col)} IS NULL` : `${checkCol(f.col)} = ?`);
      if (v !== null) params.push(v);
    }
    if (q.or) {
      const parts = q.or.split(",").map((s) => {
        const m = /^([a-z0-9_]+)\.eq\.(.*)$/.exec(s.trim());
        if (!m) throw new HttpError(400, "Diňe .eq goldanýar (or).");
        params.push(m[2]);
        return `${checkCol(m[1])} = ?`;
      });
      where.push(`(${parts.join(" OR ")})`);
    }
    const buildWhere = (op: "select" | "update" | "delete") => {
      const scope = rowScope(t, op, user);
      if (scope === null) throw forbidden();
      const w = [...where];
      const p = [...params];
      if (scope !== "all") {
        w.push(scope.sql);
        p.push(...scope.params);
      }
      return { sql: w.length ? ` WHERE ${w.join(" AND ")}` : "", params: p };
    };
    const selectByIds = (ids: string[]) =>
      ids.length
        ? (db
            .prepare(`SELECT * FROM "${t}" WHERE id IN (${ids.map(() => "?").join(",")})`)
            .all(...ids) as Record<string, unknown>[])
        : [];

    // ---- SELECT ----
    if (q.op === "select") {
      let selectList = "*";
      if (q.columns && q.columns.trim() !== "*") {
        selectList = q.columns
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
          .map(checkCol)
          .join(", ");
      }
      const w = buildWhere("select");
      const orderSql = q.order.length
        ? " ORDER BY " +
          q.order
            .map((o) => {
              const c = checkCol(o.col);
              // Postgres: ASC -> NULL-lar soňda, DESC -> NULL-lar başda
              return o.ascending ? `${c} IS NULL, ${c} ASC` : `${c} IS NOT NULL, ${c} DESC`;
            })
            .join(", ")
        : "";
      const limit = q.single ? 1 : q.limit;
      const sql = `SELECT ${selectList} FROM "${t}"${w.sql}${orderSql}${limit ? ` LIMIT ${limit}` : ""}`;
      const rows = (db.prepare(sql).all(...w.params) as Record<string, unknown>[]).map((r) => outRow(t, r));
      if (q.single === "one" && rows.length !== 1) {
        return res.status(406).json({ data: null, error: { message: "Bir setir garaşylýardy, tapylmady." } });
      }
      return res.json({ data: q.single ? (rows[0] ?? null) : rows, error: null });
    }

    // ---- INSERT ----
    if (q.op === "insert") {
      if (!q.values) throw new HttpError(400, "values ýok.");
      const list = Array.isArray(q.values) ? q.values : [q.values];
      const ids: string[] = [];
      const tx = db.transaction(() => {
        for (const raw of list) {
          const row: Record<string, unknown> = {};
          for (const [c, v] of Object.entries(raw)) {
            checkCol(c);
            if (PROTECTED_COLS.has(c)) continue;
            const cv = coerce(t, c, v);
            if (cv !== undefined) row[c] = cv;
          }
          if (!canInsert(t, user, row)) throw forbidden();
          const id = crypto.randomUUID();
          row.id = id;
          const owner = OWNER_COL[t];
          if (owner) row[owner] = user.id; // awtor hemişe sessiýadaky ulanyjy
          const keys = Object.keys(row);
          db.prepare(
            `INSERT INTO "${t}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
          ).run(...keys.map((k) => row[k]));
          ids.push(id);
        }
      });
      tx();
      emitChange(t);
      const data = q.returning ? selectByIds(ids).map((r) => outRow(t, r)) : null;
      return res.json({ data, error: null });
    }

    // ---- UPDATE ----
    if (q.op === "update") {
      if (!q.values || Array.isArray(q.values)) throw new HttpError(400, "values nädogry.");
      const set: Record<string, unknown> = {};
      for (const [c, v] of Object.entries(q.values)) {
        checkCol(c);
        if (PROTECTED_COLS.has(c)) continue;
        const cv = coerce(t, c, v);
        if (cv !== undefined) set[c] = cv;
      }
      const keys = Object.keys(set);
      if (!keys.length) return res.json({ data: null, error: null });
      if (!isAdmin(user)) {
        // WITH CHECK: admin däl ulanyjy eýeçiligi başga tarapa geçirip bilmeýär
        if (t === "teams" && "coach_id" in set) throw forbidden();
        if (t === "team_players" && "team_id" in set && !ownsTeam(user, set.team_id)) throw forbidden();
        if (t === "profiles" && "username" in set) throw forbidden();
      }
      const w = buildWhere("update");
      const ids = (db.prepare(`SELECT id FROM "${t}"${w.sql}`).all(...w.params) as { id: string }[]).map((r) => r.id);
      db.prepare(`UPDATE "${t}" SET ${keys.map((k) => `"${k}" = ?`).join(", ")}${w.sql}`).run(
        ...keys.map((k) => set[k]),
        ...w.params,
      );
      if (ids.length) emitChange(t);
      const data = q.returning ? selectByIds(ids).map((r) => outRow(t, r)) : null;
      return res.json({ data, error: null });
    }

    // ---- DELETE ----
    const w = buildWhere("delete");
    if (!q.filters.length && !q.or) throw new HttpError(400, "Filtrsiz pozmak gadagan.");
    const r = db.prepare(`DELETE FROM "${t}"${w.sql}`).run(...w.params);
    if (r.changes) emitChange(t);
    return res.json({ data: null, error: null });
  } catch (e) {
    const he = friendlyError(e);
    return res.status(he.status).json({ data: null, error: { message: he.message } });
  }
});
