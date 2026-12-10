import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { createUserWithRole, passwordSchema, requireAuth, usernameSchema, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";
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
  });
  res.json({ id, username: d.username });
});

adminRouter.delete("/users/:id", (req, res) => {
  const me = res.locals.user as AuthedUser;
  const id = req.params.id;
  if (id === me.id) {
    return res.status(400).json({ error: { message: "Öz hasabyňyzy pozup bilmersiňiz." } });
  }
  const r = db.prepare("DELETE FROM auth_users WHERE id = ?").run(id); // profiles/user_roles CASCADE
  if (!r.changes) return res.status(404).json({ error: { message: "Ulanyjy tapylmady." } });
  for (const t of ["profiles", "user_roles", "teams", "individual_registrations"]) emitChange(t);
  res.json({ ok: true });
});

// Admin maglumatlar bazasynyň dolandyryşy. Hasap/rol tablisalary goragly saklanýar.
const MANAGEABLE_TABLES = ["teams", "team_players", "individual_registrations", "matches", "venues", "media_assets"] as const;
adminRouter.get("/database/tables", (_req, res) => {
  const tables = MANAGEABLE_TABLES.map((name) => ({
    name,
    count: (db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get() as { n: number }).n,
  }));
  res.json({ data: tables });
});
adminRouter.delete("/database/:table", (req, res) => {
  const table = req.params.table;
  if (!MANAGEABLE_TABLES.includes(table as typeof MANAGEABLE_TABLES[number])) {
    return res.status(400).json({ error: { message: "Bu tablisa köpçülikleýin pozmak üçin rugsat berilmeýär." } });
  }
  const remove = db.transaction(() => {
    if (table === "media_assets") {
      const files = db.prepare("SELECT stored_name FROM media_assets").all() as { stored_name: string }[];
      const dir = path.resolve(process.cwd(), "uploads");
      for (const file of files) { try { fs.unlinkSync(path.join(dir, file.stored_name)); } catch {} }
    }
    const result = db.prepare(`DELETE FROM "${table}"`).run();
    return result.changes;
  });
  const deleted = remove();
  emitChange(table);
  res.json({ ok: true, deleted });
});
