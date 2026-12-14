import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { createUserWithRole, passwordSchema, requireAuth, usernameSchema, type AuthedUser } from "./auth";
import { DATABASE_PATH } from "./config";
import { db } from "./db";
import { emitChange } from "./events";
import { seedInitialData } from "./seed";
import fs from "node:fs";
import path from "node:path";

export const adminRouter = Router();

adminRouter.use(requireAuth, (_req, res, next) => {
  const u = res.locals.user as AuthedUser;
  if (!u.roles.includes("admin")) {
    return res.status(403).json({ error: { message: "Diňe admin bu amaly edip biler." } });
  }
  next();
});

adminRouter.post("/users", async (req, res) => {
  const parsed = z
    .object({
      username: usernameSchema,
      full_name: z.string().trim().min(1, "Ady giriziň").max(120),
      password: passwordSchema,
      role: z.enum(["admin", "coach", "player"]),
      faculty: z.string().trim().max(120).nullable().optional(),
      department: z.string().trim().max(120).nullable().optional(),
      team_name: z.string().trim().max(120).nullable().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const d = parsed.data;
  if (db.prepare("SELECT 1 FROM auth_users WHERE lower(username) = ?").get(d.username)) {
    return res.status(409).json({ error: { message: "Bu ulanyjy ady eýýäm bar." } });
  }
  const password_hash = await bcrypt.hash(d.password, 10);
  const { id } = createUserWithRole({
    username: d.username,
    full_name: d.full_name,
    password_hash,
    role: d.role,
    faculty: d.faculty ?? null,
    department: d.department ?? null,
    team_name: d.team_name ?? null,
  });
  res.json({ id, username: d.username });
});

adminRouter.put("/users/:id", async (req, res) => {
  const me = res.locals.user as AuthedUser;
  const id = req.params.id;
  const parsed = z
    .object({
      full_name: z.string().trim().min(1).max(120).optional(),
      faculty: z.string().trim().max(120).nullable().optional(),
      department: z.string().trim().max(120).nullable().optional(),
      team_name: z.string().trim().max(120).nullable().optional(),
      role: z.enum(["admin", "coach", "player"]).optional(),
      password: passwordSchema.optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const exists = db.prepare("SELECT id FROM auth_users WHERE id = ?").get(id);
  if (!exists) return res.status(404).json({ error: { message: "Ulanyjy tapylmady." } });

  const d = parsed.data;
  if (
    d.full_name !== undefined ||
    d.faculty !== undefined ||
    d.department !== undefined ||
    d.team_name !== undefined
  ) {
    db.prepare(
      `UPDATE profiles
       SET full_name = COALESCE(?, full_name),
           faculty = CASE WHEN ? THEN ? ELSE faculty END,
           department = CASE WHEN ? THEN ? ELSE department END,
           team_name = CASE WHEN ? THEN ? ELSE team_name END
       WHERE id = ?`,
    ).run(
      d.full_name ?? null,
      d.faculty !== undefined ? 1 : 0,
      d.faculty ?? null,
      d.department !== undefined ? 1 : 0,
      d.department ?? null,
      d.team_name !== undefined ? 1 : 0,
      d.team_name ?? null,
      id,
    );
  }
  if (d.role && id !== me.id) {
    db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(id);
    db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, ?)").run(id, d.role);
  }
  if (d.password) {
    const hash = await bcrypt.hash(d.password, 10);
    db.prepare("UPDATE auth_users SET password_hash = ? WHERE id = ?").run(hash, id);
  }
  emitChange("profiles");
  emitChange("user_roles");
  res.json({ ok: true });
});

adminRouter.delete("/users/:id", (req, res) => {
  const me = res.locals.user as AuthedUser;
  const id = req.params.id;
  if (id === me.id) {
    return res.status(400).json({ error: { message: "Öz hasabyňyzy pozup bilmersiňiz." } });
  }
  const r = db.prepare("DELETE FROM auth_users WHERE id = ?").run(id);
  if (!r.changes) return res.status(404).json({ error: { message: "Ulanyjy tapylmady." } });
  for (const t of ["profiles", "user_roles", "teams", "individual_registrations"]) emitChange(t);
  res.json({ ok: true });
});

const MANAGEABLE_TABLES = [
  "teams",
  "team_players",
  "individual_registrations",
  "matches",
  "venues",
  "media_assets",
  "announcements",
  "suggestions",
  "season_awards",
  "seasons",
  "holidays",
] as const;

type ManageableTable = (typeof MANAGEABLE_TABLES)[number];

const DEPENDENT_TABLES: Partial<Record<ManageableTable, ManageableTable[]>> = {
  teams: ["team_players", "matches", "season_awards", "suggestions"],
  matches: ["media_assets"],
  individual_registrations: ["matches"],
};

function getTablesSummary() {
  return MANAGEABLE_TABLES.map((name) => ({
    name,
    count: (db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get() as { n: number }).n,
  }));
}

function getDbFileSize(): number {
  try {
    return fs.statSync(DATABASE_PATH).size;
  } catch {
    return 0;
  }
}

adminRouter.get("/database/tables", (_req, res) => {
  const tables = getTablesSummary();
  res.json({
    data: tables,
    meta: {
      dbSizeBytes: getDbFileSize(),
      tableCount: tables.length,
    },
  });
});

adminRouter.get("/database/tables/:table/rows", (req, res) => {
  const table = req.params.table;
  if (!MANAGEABLE_TABLES.includes(table as ManageableTable)) {
    return res.status(400).json({ error: { message: "Bu tablisa gözden geçirmek üçin elýeterli däl." } });
  }
  try {
    const rows = db.prepare(`SELECT * FROM "${table}" LIMIT 50`).all() as Record<string, unknown>[];
    res.json({ data: rows, table });
  } catch (e: any) {
    console.error("Database row preview error:", e);
    res.status(500).json({ error: { message: "Tablisa setirlerini okap bolmady." } });
  }
});

adminRouter.get("/database/export", (_req, res) => {
  try {
    const tablesData: Record<string, unknown[]> = {};
    for (const table of MANAGEABLE_TABLES) {
      tablesData[table] = db.prepare(`SELECT * FROM "${table}"`).all();
    }
    const settings = db.prepare("SELECT * FROM app_settings WHERE singleton = 1").get();
    const payload = {
      exported_at: new Date().toISOString(),
      app: "Sport ulgamy",
      tables: tablesData,
      app_settings: settings ?? null,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="sport-baza-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (e: any) {
    console.error("Database export error:", e);
    res.status(500).json({ error: { message: "Baza ätiýaçlyk göçürişini taýýarlap bolmady." } });
  }
});

adminRouter.post("/database/reseed", async (_req, res) => {
  try {
    await seedInitialData();
    for (const t of MANAGEABLE_TABLES) emitChange(t);
    emitChange("app_settings");
    res.json({ ok: true, data: getTablesSummary() });
  } catch (e: any) {
    console.error("Database reseed error:", e);
    res.status(500).json({ error: { message: "Başlangyç maglumatlary dikeldip bolmady." } });
  }
});

adminRouter.delete("/database/:table", (req, res) => {
  const table = req.params.table as ManageableTable;
  if (!MANAGEABLE_TABLES.includes(table)) {
    return res.status(400).json({ error: { message: "Bu tablisa köpçülikleýin pozmak üçin rugsat berilmeýär." } });
  }
  try {
    const remove = db.transaction(() => {
      if (table === "media_assets") {
        const files = db.prepare("SELECT stored_name FROM media_assets").all() as { stored_name: string }[];
        const dir = path.resolve(process.cwd(), "uploads");
        for (const file of files) {
          if (file.stored_name.startsWith("seed_")) continue;
          try {
            fs.unlinkSync(path.join(dir, file.stored_name));
          } catch {
            /* ignore */
          }
        }
      }
      const result = db.prepare(`DELETE FROM "${table}"`).run();
      if (table === "seasons") {
        db.prepare(`UPDATE app_settings SET season_statuses = '{}' WHERE singleton = 1`).run();
      }
      return result.changes;
    });
    const deleted = Number(remove());
    emitChange(table);
    for (const dep of DEPENDENT_TABLES[table] ?? []) {
      emitChange(dep);
    }
    if (table === "seasons") emitChange("app_settings");
    res.json({ ok: true, deleted });
  } catch (e: any) {
    console.error("Database clear error:", e);
    res.status(500).json({ error: { message: "Tablisa arassalananda ýalňyşlyk ýüze çykdy." } });
  }
});
