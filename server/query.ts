import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";

const TABLES = [
  "profiles",
  "user_roles",
  "teams",
  "team_players",
  "individual_registrations",
  "matches",
  "venues",
  "app_settings",
  "season_awards",
  "seasons",
  "holidays",
] as const;
type Table = (typeof TABLES)[number];

const JSON_COLS: Partial<Record<Table, string[]>> = {
  teams: ["sports"],
  matches: ["details"],
  app_settings: ["sport_modes", "season_statuses"],
};
const BOOL_COLS: Partial<Record<Table, string[]>> = {
  venues: ["active"],
  seasons: ["is_current"],
  holidays: ["active"],
};
const FK_NULLABLE_COLS = new Set([
  "coach_id",
  "player_user_id",
  "team1_id",
  "team2_id",
  "player1_id",
  "player2_id",
  "team_id",
]);
const PROTECTED_COLS = new Set(["id", "created_at", "updated_at", "created_by", "registered_by"]);
const OWNER_COL: Partial<Record<Table, string>> = {
  teams: "created_by",
  matches: "created_by",
  individual_registrations: "registered_by",
  season_awards: "created_by",
  holidays: "created_by",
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
const isGuest = (u: AuthedUser) => u.roles.includes("guest");
const isAdmin = (u: AuthedUser) => u.roles.includes("admin");
const isStaff = (u: AuthedUser) => isAdmin(u) || u.roles.includes("coach");
const ownsTeam = (u: AuthedUser, teamId: unknown) =>
  typeof teamId === "string" &&
  !!db.prepare("SELECT 1 FROM teams WHERE id = ? AND (coach_id = ? OR created_by = ?)").get(teamId, u.id, u.id);

function rowScope(t: Table, op: "select" | "update" | "delete", u: AuthedUser): Scope {
  if (isGuest(u)) {
    if (op !== "select") return null;
    if (t === "user_roles" || t === "profiles") return null;
    return "all";
  }

  switch (t) {
    case "profiles":
      if (op === "select") return "all";
      return op === "update" ? { sql: `"id" = ?`, params: [u.id] } : null;
    case "user_roles":
      if (isAdmin(u)) return "all";
      return op === "select" ? { sql: `"user_id" = ?`, params: [u.id] } : null;
    case "teams":
      if (op === "select" || isStaff(u)) return "all";
      return null;
    case "team_players":
      if (op === "select" || isStaff(u)) return "all";
      return null;
    case "individual_registrations":
      if (op === "select" || isAdmin(u)) return "all";
      return { sql: `"registered_by" = ?`, params: [u.id] };
    case "matches":
      return op === "select" || isStaff(u) ? "all" : null;
    case "venues":
      return op === "select" || isAdmin(u) ? "all" : null;
    case "app_settings":
      return op === "select" || isAdmin(u) ? "all" : null;
    case "season_awards":
      return op === "select" || isStaff(u) ? "all" : null;
    case "seasons":
      return op === "select" || isStaff(u) ? "all" : null;
    case "holidays":
      return op === "select" || isAdmin(u) ? "all" : null;
  }
}

function canInsert(t: Table, u: AuthedUser, row: Record<string, unknown>): boolean {
  if (isGuest(u)) return false;
  switch (t) {
    case "profiles":
      return false;
    case "teams":
    case "matches":
    case "season_awards":
    case "seasons":
      return isStaff(u);
    case "team_players":
      return isAdmin(u) || isStaff(u) || ownsTeam(u, row.team_id);
    case "individual_registrations":
      return isStaff(u) || row.player_user_id === u.id;
    case "user_roles":
    case "venues":
    case "app_settings":
    case "holidays":
      return isAdmin(u);
  }
}

function coerce(t: Table, col: string, v: unknown): unknown {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (FK_NULLABLE_COLS.has(col) && typeof v === "string" && v.trim() === "") return null;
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
        row[c] = c === "sports" ? [] : {};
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
  filters: z
    .array(z.object({ col: z.string(), val: z.union([z.string(), z.number(), z.boolean(), z.null()]) }))
    .default([]),
  or: z.string().max(1000).optional(),
  order: z.array(z.object({ col: z.string(), ascending: z.boolean().default(true) })).default([]),
  limit: z.number().int().positive().max(10000).optional(),
  values: z.union([z.record(z.string(), z.unknown()), z.array(z.record(z.string(), z.unknown()))]).optional(),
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
          if (owner) row[owner] = user.id;
          const keys = Object.keys(row);
          if (t === "seasons" && Number(row.is_current) === 1 && typeof row.name === "string") {
            db.prepare(`UPDATE seasons SET is_current = 0`).run();
            db.prepare(`UPDATE app_settings SET season = ? WHERE singleton = 1`).run(row.name);
          }
          db.prepare(
            `INSERT INTO "${t}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
          ).run(...keys.map((k) => row[k]));
          ids.push(id);
        }
      });
      tx();
      emitChange(t);
      if (t === "seasons") emitChange("app_settings");
      const data = q.returning ? selectByIds(ids).map((r) => outRow(t, r)) : null;
      return res.json({ data, error: null });
    }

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
        if (t === "teams" && "coach_id" in set) throw forbidden();
        if (t === "team_players" && "team_id" in set && !ownsTeam(user, set.team_id)) throw forbidden();
        if (t === "profiles" && "username" in set) throw forbidden();
      }
      const w = buildWhere("update");
      const ids = (db.prepare(`SELECT id FROM "${t}"${w.sql}`).all(...w.params) as { id: string }[]).map((r) => r.id);
      const tx = db.transaction(() => {
        if (t === "seasons" && Number(set.is_current) === 1 && ids.length) {
          db.prepare(`UPDATE seasons SET is_current = 0 WHERE id != ?`).run(ids[0]);
        }
        db.prepare(`UPDATE "${t}" SET ${keys.map((k) => `"${k}" = ?`).join(", ")}${w.sql}`).run(
          ...keys.map((k) => set[k]),
          ...w.params,
        );
        if (t === "seasons" && ids.length) {
          const updatedRow = db.prepare(`SELECT name, status, is_current FROM seasons WHERE id = ?`).get(ids[0]) as
            | { name: string; status: string; is_current: number }
            | undefined;
          if (updatedRow) {
            if (updatedRow.is_current) {
              db.prepare(`UPDATE app_settings SET season = ? WHERE singleton = 1`).run(updatedRow.name);
            }
            const settings = db.prepare("SELECT id, season_statuses FROM app_settings WHERE singleton = 1").get() as
              | { id: string; season_statuses?: string }
              | undefined;
            if (settings) {
              let statuses: Record<string, string> = {};
              try {
                statuses = settings.season_statuses ? JSON.parse(settings.season_statuses) : {};
              } catch {
                statuses = {};
              }
              statuses[updatedRow.name] = updatedRow.status;
              db.prepare("UPDATE app_settings SET season_statuses = ? WHERE id = ?").run(
                JSON.stringify(statuses),
                settings.id,
              );
            }
          }
        }
      });
      tx();
      if (ids.length) {
        emitChange(t);
        if (t === "seasons") emitChange("app_settings");
      }
      const data = q.returning ? selectByIds(ids).map((r) => outRow(t, r)) : null;
      return res.json({ data, error: null });
    }

    const w = buildWhere("delete");
    if (!q.filters.length && !q.or) throw new HttpError(400, "Filtrsiz pozmak gadagan.");
    const r = db.prepare(`DELETE FROM "${t}"${w.sql}`).run(...w.params);
    if (Number(r.changes)) emitChange(t);
    return res.json({ data: null, error: null });
  } catch (e) {
    const he = friendlyError(e);
    return res.status(he.status).json({ data: null, error: { message: he.message } });
  }
});

// Dedicated endpoint for coach/admin to update sport league/bracket mode cleanly
queryRouter.post("/sport-mode", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (!isStaff(user)) return res.status(403).json({ error: { message: "Diňe admin ýa-da trener üýtgedip biler." } });
  const parsed = z
    .object({
      sport: z.enum(["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"]),
      mode: z.enum(["league", "bracket"]),
      bracket_size: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry maglumat." } });

  const row = db.prepare("SELECT id, sport_modes FROM app_settings LIMIT 1").get() as
    | { id: string; sport_modes: string }
    | undefined;
  let current: Record<string, any> = {};
  try {
    current = row?.sport_modes ? JSON.parse(row.sport_modes) : {};
  } catch {
    current = {};
  }
  current[parsed.data.sport] = {
    mode: parsed.data.mode,
    bracket_size: parsed.data.bracket_size ?? current[parsed.data.sport]?.bracket_size ?? 8,
  };
  if (row) {
    db.prepare("UPDATE app_settings SET sport_modes = ? WHERE id = ?").run(JSON.stringify(current), row.id);
    emitChange("app_settings");
  }
  res.json({ ok: true, sport_modes: current });
});

// Atomic bracket generate/refresh endpoint
queryRouter.post("/bracket/generate", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (!isStaff(user)) return res.status(403).json({ error: { message: "Diňe admin ýa-da trener shema düzüp biler." } });

  const MatchPayload = z.object({
    sport: z.enum(["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"]),
    season: z.string().trim().min(1).max(32).default("2025/2026"),
    round_number: z.number().int().min(1).max(20),
    team1_id: z.string().nullable().optional(),
    team2_id: z.string().nullable().optional(),
    player1_id: z.string().nullable().optional(),
    player2_id: z.string().nullable().optional(),
    match_date: z.string().trim().min(1).max(30),
    match_time: z.string().trim().min(1).max(20),
    duration_minutes: z.number().int().min(5).max(300).default(60),
    venue: z.string().trim().min(1).max(120),
    status: z.string().trim().default("planned"),
    score1: z.number().int().nullable().optional(),
    score2: z.number().int().nullable().optional(),
    details: z.record(z.string(), z.unknown()).default({}),
  });

  const parsed = z
    .object({
      sport: z.enum(["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"]),
      season: z.string().trim().min(1).max(32).default("2025/2026"),
      bracket_size: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]),
      matches: z.array(MatchPayload).min(1).max(16),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: { message: "Shema maglumatlary nädogry." } });
  }

  const { sport, season, bracket_size, matches } = parsed.data;
  try {
    const tx = db.transaction(() => {
      db.prepare(
        `DELETE FROM matches
         WHERE sport = ? AND season = ? AND json_extract(details, '$.stage') = 'bracket'`,
      ).run(sport, season);

      const ins = db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, player1_id, player2_id,
                              match_date, match_time, duration_minutes, venue, status, score1, score2, details, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const m of matches) {
        const t1 = m.team1_id?.trim() || null;
        const t2 = m.team2_id?.trim() || null;
        const p1 = m.player1_id?.trim() || null;
        const p2 = m.player2_id?.trim() || null;
        if (t1 && !db.prepare("SELECT 1 FROM teams WHERE id = ?").get(t1)) {
          throw new HttpError(400, "Saýlanan 1-nji komanda tapylmady.");
        }
        if (t2 && !db.prepare("SELECT 1 FROM teams WHERE id = ?").get(t2)) {
          throw new HttpError(400, "Saýlanan 2-nji komanda tapylmady.");
        }
        if (p1 && !db.prepare("SELECT 1 FROM individual_registrations WHERE id = ?").get(p1)) {
          throw new HttpError(400, "Saýlanan 1-nji oýunçy tapylmady.");
        }
        if (p2 && !db.prepare("SELECT 1 FROM individual_registrations WHERE id = ?").get(p2)) {
          throw new HttpError(400, "Saýlanan 2-nji oýunçy tapylmady.");
        }
        ins.run(
          crypto.randomUUID(),
          sport,
          season,
          m.round_number,
          t1,
          t2,
          p1,
          p2,
          m.match_date,
          m.match_time,
          m.duration_minutes,
          m.venue,
          m.status,
          m.score1 ?? null,
          m.score2 ?? null,
          JSON.stringify(m.details),
          user.id,
        );
      }

      const row = db.prepare("SELECT id, sport_modes FROM app_settings LIMIT 1").get() as
        | { id: string; sport_modes: string }
        | undefined;
      let current: Record<string, any> = {};
      try {
        current = row?.sport_modes ? JSON.parse(row.sport_modes) : {};
      } catch {
        current = {};
      }
      current[sport] = { mode: "bracket", bracket_size };
      if (row) {
        db.prepare("UPDATE app_settings SET sport_modes = ? WHERE id = ?").run(JSON.stringify(current), row.id);
      }
    });
    tx();
    emitChange("matches");
    emitChange("app_settings");
    res.json({ ok: true, count: matches.length });
  } catch (e: any) {
    console.error("Bracket generate error:", e);
    res.status(500).json({ error: { message: "Pleý-off shemasy döredilende ýalňyşlyk ýüze çykdy." } });
  }
});

// Atomic bracket clear endpoint
queryRouter.delete("/bracket/:sport", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (!isStaff(user)) return res.status(403).json({ error: { message: "Diňe admin ýa-da trener arassalap biler." } });
  const sport = req.params.sport;
  if (!["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"].includes(sport)) {
    return res.status(400).json({ error: { message: "Nädogry sport görnüşi." } });
  }
  const season = typeof req.query.season === "string" && req.query.season.trim() ? req.query.season.trim() : null;

  const tx = db.transaction(() => {
    const r = season
      ? db
          .prepare(
            `DELETE FROM matches WHERE sport = ? AND season = ? AND json_extract(details, '$.stage') = 'bracket'`,
          )
          .run(sport, season)
      : db
          .prepare(`DELETE FROM matches WHERE sport = ? AND json_extract(details, '$.stage') = 'bracket'`)
          .run(sport);

    const row = db.prepare("SELECT id, sport_modes FROM app_settings LIMIT 1").get() as
      | { id: string; sport_modes: string }
      | undefined;
    let current: Record<string, any> = {};
    try {
      current = row?.sport_modes ? JSON.parse(row.sport_modes) : {};
    } catch {
      current = {};
    }
    current[sport] = { mode: "league", bracket_size: current[sport]?.bracket_size ?? 8 };
    if (row) {
      db.prepare("UPDATE app_settings SET sport_modes = ? WHERE id = ?").run(JSON.stringify(current), row.id);
    }
    return Number(r.changes);
  });

  const deleted = tx();
  emitChange("matches");
  emitChange("app_settings");
  res.json({ ok: true, deleted });
});

// Atomic bulk delete for data tables ("Select All")
queryRouter.post("/bulk-delete", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (isGuest(user)) return res.status(403).json({ error: { message: "Myhman tertibinde pozup bolmaýar." } });
  const parsed = z
    .object({
      table: z.enum([
        "matches",
        "teams",
        "team_players",
        "individual_registrations",
        "venues",
        "season_awards",
        "seasons",
        "holidays",
      ]),
      ids: z.array(z.string().min(1)).min(1).max(500),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry sorag." } });

  const { table, ids } = parsed.data;
  if ((table === "venues" || table === "holidays") && !isAdmin(user)) {
    return res.status(403).json({ error: { message: "Diňe admin bu maglumatlary pozup biler." } });
  }
  if (!isStaff(user)) {
    return res.status(403).json({ error: { message: "Diňe admin ýa-da trener pozup biler." } });
  }

  const placeholders = ids.map(() => "?").join(",");
  const r = db.prepare(`DELETE FROM "${table}" WHERE id IN (${placeholders})`).run(...ids);
  if (Number(r.changes)) emitChange(table);
  res.json({ ok: true, deleted: Number(r.changes) });
});

// Atomically set the active current season and sync app_settings.season
queryRouter.post("/seasons/set-current", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (!isStaff(user)) {
    return res.status(403).json({ error: { message: "Diňe admin ýa-da trener häzirki möwsümi saýlap biler." } });
  }
  const parsed = z
    .object({
      id: z.string().trim().min(1).optional(),
      name: z.string().trim().min(1).max(64).optional(),
    })
    .refine((d) => Boolean(d.id || d.name), { message: "Möwsüm görkezilmedi." })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry möwsüm maglumaty." } });

  const seasonRow = parsed.data.id
    ? (db.prepare("SELECT id, name FROM seasons WHERE id = ?").get(parsed.data.id) as
        | { id: string; name: string }
        | undefined)
    : (db.prepare("SELECT id, name FROM seasons WHERE name = ?").get(parsed.data.name) as
        | { id: string; name: string }
        | undefined);

  if (!seasonRow) {
    return res.status(404).json({ error: { message: "Möwsüm tapylmady." } });
  }

  db.transaction(() => {
    db.prepare("UPDATE seasons SET is_current = 0").run();
    db.prepare("UPDATE seasons SET is_current = 1 WHERE id = ?").run(seasonRow.id);
    db.prepare("UPDATE app_settings SET season = ? WHERE singleton = 1").run(seasonRow.name);
  })();

  emitChange("seasons");
  emitChange("app_settings");
  res.json({ ok: true, season: seasonRow.name, id: seasonRow.id });
});

// Toggle season completion status (active | completed)
queryRouter.post("/season-status", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (!isStaff(user)) {
    return res.status(403).json({ error: { message: "Diňe admin ýa-da trener möwsümi tamamlap biler." } });
  }
  const parsed = z
    .object({
      season: z.string().trim().min(1).max(64),
      status: z.enum(["active", "completed"]),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry möwsüm maglumaty." } });

  const row = db.prepare("SELECT id, season_statuses FROM app_settings LIMIT 1").get() as
    | { id: string; season_statuses?: string }
    | undefined;
  let current: Record<string, string> = {};
  try {
    current = row?.season_statuses ? JSON.parse(row.season_statuses) : {};
  } catch {
    current = {};
  }
  current[parsed.data.season] = parsed.data.status;

  db.transaction(() => {
    if (row) {
      db.prepare("UPDATE app_settings SET season_statuses = ? WHERE id = ?").run(
        JSON.stringify(current),
        row.id,
      );
    }
    const existingSeason = db.prepare("SELECT id FROM seasons WHERE name = ?").get(parsed.data.season) as
      | { id: string }
      | undefined;
    if (existingSeason) {
      db.prepare("UPDATE seasons SET status = ? WHERE id = ?").run(parsed.data.status, existingSeason.id);
    } else {
      db.prepare("INSERT INTO seasons (id, name, status, is_current) VALUES (?, ?, ?, 0)").run(
        crypto.randomUUID(),
        parsed.data.season,
        parsed.data.status,
      );
    }
  })();

  emitChange("app_settings");
  emitChange("seasons");
  res.json({ ok: true, season_statuses: current });
});
