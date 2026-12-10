import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";

export const announcementsRouter = Router();
announcementsRouter.use(requireAuth);

const isAdmin = (u: AuthedUser) => u.roles.includes("admin");

announcementsRouter.get("/", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.content, a.sport, a.match_date, a.venue,
              a.priority, a.pinned, a.created_by, a.created_at, a.updated_at,
              COALESCE(p.full_name, p.username, 'Admin') AS author_name
       FROM announcements a
       LEFT JOIN profiles p ON p.id = a.created_by
       ORDER BY a.pinned DESC, a.created_at DESC`,
    )
    .all()
    .map((r: any) => ({ ...r, pinned: !!r.pinned }));
  res.json({ data: rows });
});

const AnnouncementBody = z.object({
  title: z.string().trim().min(2, "Sözbaşy giriziň").max(160),
  content: z.string().trim().min(2, "Bildiriş mazmunyny giriziň").max(2000),
  sport: z.string().trim().max(40).nullable().optional(),
  match_date: z.string().trim().max(40).nullable().optional(),
  venue: z.string().trim().max(120).nullable().optional(),
  priority: z.enum(["normal", "important", "urgent"]).default("normal"),
  pinned: z.boolean().default(false),
});

announcementsRouter.post("/", (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (!isAdmin(u)) return res.status(403).json({ error: { message: "Diňe admin bildiriş goýup biler." } });
  const parsed = AnnouncementBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const d = parsed.data;
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO announcements (id, title, content, sport, match_date, venue, priority, pinned, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    d.title,
    d.content,
    d.sport || null,
    d.match_date || null,
    d.venue || null,
    d.priority,
    d.pinned ? 1 : 0,
    u.id,
  );
  emitChange("announcements");
  res.json({ data: { id } });
});

announcementsRouter.put("/:id", (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (!isAdmin(u)) return res.status(403).json({ error: { message: "Diňe admin bildirişi üýtgedip biler." } });
  const parsed = AnnouncementBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const d = parsed.data;
  const r = db
    .prepare(
      `UPDATE announcements
       SET title = ?, content = ?, sport = ?, match_date = ?, venue = ?, priority = ?, pinned = ?
       WHERE id = ?`,
    )
    .run(
      d.title,
      d.content,
      d.sport || null,
      d.match_date || null,
      d.venue || null,
      d.priority,
      d.pinned ? 1 : 0,
      req.params.id,
    );
  if (!r.changes) return res.status(404).json({ error: { message: "Bildiriş tapylmady." } });
  emitChange("announcements");
  res.json({ ok: true });
});

announcementsRouter.delete("/:id", (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (!isAdmin(u)) return res.status(403).json({ error: { message: "Diňe admin bildirişi pozup biler." } });
  const r = db.prepare("DELETE FROM announcements WHERE id = ?").run(req.params.id);
  if (!r.changes) return res.status(404).json({ error: { message: "Bildiriş tapylmady." } });
  emitChange("announcements");
  res.json({ ok: true });
});

// ======================== SUGGESTIONS (TEKLIP / JOGAP) ========================
export const suggestionsRouter = Router();
suggestionsRouter.use(requireAuth);

const isGuest = (u: AuthedUser) => u.roles.includes("guest");

suggestionsRouter.get("/", (_req, res) => {
  const u = res.locals.user as AuthedUser;
  if (isGuest(u)) return res.json({ data: [] });
  const baseQuery = `
    SELECT s.id, s.user_id, s.team_id, s.sport, s.subject, s.message, s.status,
           s.admin_reply, s.replied_by, s.replied_at, s.created_at, s.updated_at,
           COALESCE(ap.full_name, ap.username, 'Oýunçy') AS author_name,
           ap.username AS author_username,
           t.name AS team_name,
           COALESCE(rp.full_name, rp.username) AS replier_name
    FROM suggestions s
    LEFT JOIN profiles ap ON ap.id = s.user_id
    LEFT JOIN teams t ON t.id = s.team_id
    LEFT JOIN profiles rp ON rp.id = s.replied_by
  `;
  const rows = isAdmin(u)
    ? db.prepare(`${baseQuery} ORDER BY CASE WHEN s.status = 'pending' THEN 0 ELSE 1 END, s.created_at DESC`).all()
    : db.prepare(`${baseQuery} WHERE s.user_id = ? ORDER BY s.created_at DESC`).all(u.id);

  res.json({ data: rows });
});

suggestionsRouter.post("/", (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (isGuest(u)) {
    return res.status(403).json({ error: { message: "Myhman tertibinde teklip ugradyp bolmaýar. Hasabyňyz bilen giriň." } });
  }
  const parsed = z
    .object({
      team_id: z.string().trim().max(64).nullable().optional(),
      sport: z.string().trim().max(40).nullable().optional(),
      subject: z.string().trim().min(2, "Mowzugy giriziň").max(160),
      message: z.string().trim().min(3, "Teklibiňizi ýazyň").max(2000),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const d = parsed.data;
  if (d.team_id) {
    const teamExists = db.prepare("SELECT 1 FROM teams WHERE id = ?").get(d.team_id);
    if (!teamExists) return res.status(400).json({ error: { message: "Saýlanan komanda tapylmady." } });
  }
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO suggestions (id, user_id, team_id, sport, subject, message, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
  ).run(id, u.id, d.team_id || null, d.sport || null, d.subject, d.message);
  emitChange("suggestions");
  res.json({ data: { id } });
});

suggestionsRouter.put("/:id/reply", (req, res) => {
  const u = res.locals.user as AuthedUser;
  if (!isAdmin(u)) return res.status(403).json({ error: { message: "Diňe admin jogap berip biler." } });
  const parsed = z
    .object({
      admin_reply: z.string().trim().min(1, "Jogaby ýazyň").max(2000),
      status: z.enum(["answered", "closed"]).default("answered"),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues[0].message } });
  const now = new Date().toISOString();
  const r = db
    .prepare(
      `UPDATE suggestions
       SET admin_reply = ?, status = ?, replied_by = ?, replied_at = ?
       WHERE id = ?`,
    )
    .run(parsed.data.admin_reply, parsed.data.status, u.id, now, req.params.id);
  if (!r.changes) return res.status(404).json({ error: { message: "Teklip tapylmady." } });
  emitChange("suggestions");
  res.json({ ok: true });
});

suggestionsRouter.delete("/:id", (req, res) => {
  const u = res.locals.user as AuthedUser;
  const row = db.prepare("SELECT user_id, status FROM suggestions WHERE id = ?").get(req.params.id) as
    | { user_id: string; status: string }
    | undefined;
  if (!row) return res.status(404).json({ error: { message: "Teklip tapylmady." } });
  if (!isAdmin(u) && (row.user_id !== u.id || row.status !== "pending")) {
    return res.status(403).json({ error: { message: "Bu teklibi pozmaga rugsat ýok." } });
  }
  db.prepare("DELETE FROM suggestions WHERE id = ?").run(req.params.id);
  emitChange("suggestions");
  res.json({ ok: true });
});
