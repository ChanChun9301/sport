import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";

export const mediaRouter = Router();

const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const allowed = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

function sanitizeSvg(raw: string): string | null {
  if (!/<svg[\s>]/i.test(raw)) return null;
  let cleaned = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(iframe|object|embed|applet|meta)[^>]*>([\s\S]*?<\/\1>)?/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*["']\s*(?:javascript|vbscript|data:text\/html)[^"']*["']/gi, "");
  if (!/<svg[\s>]/i.test(cleaned)) return null;
  return cleaned;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext =
      path.extname(file.originalname).toLowerCase() ||
      (file.mimetype === "image/svg+xml" ? ".svg" : file.mimetype.startsWith("video/") ? ".mp4" : ".png");
    cb(null, crypto.randomUUID() + ext);
  },
});

const uploader = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, allowed.has(file.mimetype)),
});

mediaRouter.use(requireAuth);

const TagSchema = z.array(
  z.object({
    id: z.string().max(64).optional(),
    name: z.string().trim().min(1).max(120),
    team_name: z.string().trim().max(120).optional(),
  }),
);

function parseTags(raw: unknown): Array<{ id?: string; name: string; team_name?: string }> {
  if (Array.isArray(raw)) {
    const p = TagSchema.safeParse(raw);
    return p.success ? p.data : [];
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const p = TagSchema.safeParse(JSON.parse(raw));
      return p.success ? p.data : [];
    } catch {
      return [];
    }
  }
  return [];
}

mediaRouter.get("/", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.id, m.original_name, m.title, m.description, m.sport,
              m.match_id, m.tagged_players,
              m.mime_type, m.media_type, m.size_bytes, m.url, m.uploaded_by, m.created_at,
              COALESCE(p.full_name, p.username, 'Ulanyjy') AS uploader_name,
              mt.match_date, mt.match_time, mt.sport AS match_sport,
              COALESCE(t1.name, ir1.full_name) AS side1_name,
              COALESCE(t2.name, ir2.full_name) AS side2_name
       FROM media_assets m
       LEFT JOIN profiles p ON p.id = m.uploaded_by
       LEFT JOIN matches mt ON mt.id = m.match_id
       LEFT JOIN teams t1 ON t1.id = mt.team1_id
       LEFT JOIN teams t2 ON t2.id = mt.team2_id
       LEFT JOIN individual_registrations ir1 ON ir1.id = mt.player1_id
       LEFT JOIN individual_registrations ir2 ON ir2.id = mt.player2_id
       ORDER BY m.created_at DESC`,
    )
    .all()
    .map((r: any) => ({
      ...r,
      tagged_players: parseTags(r.tagged_players),
      match_label:
        r.match_id && (r.side1_name || r.side2_name)
          ? `${r.side1_name ?? "—"} vs ${r.side2_name ?? "—"}`
          : null,
    }));
  res.json({ data: rows });
});

mediaRouter.post("/upload", (req, res, next) => {
  const user = res.locals.user as AuthedUser;
  if (user.roles.includes("guest")) {
    return res.status(403).json({ error: { message: "Myhman tertibinde faýl ýükläp bolmaýar." } });
  }
  next();
}, uploader.single("file"), (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({
      error: { message: "PNG, JPG, WEBP, GIF, SVG surat ýa-da MP4/WEBM/MOV wideo saýlaň." },
    });
  }

  // Sanitize SVG files before storing on disk
  if (file.mimetype === "image/svg+xml" || path.extname(file.filename).toLowerCase() === ".svg") {
    try {
      const fullPath = path.join(uploadDir, file.filename);
      const rawSvg = fs.readFileSync(fullPath, "utf8");
      const safeSvg = sanitizeSvg(rawSvg);
      if (!safeSvg) {
        fs.unlinkSync(fullPath);
        return res.status(400).json({ error: { message: "Nädogry ýa-da howply SVG faýl." } });
      }
      fs.writeFileSync(fullPath, safeSvg, "utf8");
    } catch {
      return res.status(400).json({ error: { message: "SVG faýlyny işläp bolmady." } });
    }
  }

  const user = res.locals.user as AuthedUser;
  const mediaType = file.mimetype.startsWith("image/") ? "image" : "video";
  const url = `/uploads/${file.filename}`;
  const purpose = typeof req.body?.purpose === "string" ? req.body.purpose : "gallery";

  if (purpose === "logo" || purpose === "avatar" || purpose === "player") {
    return res.json({
      data: {
        id: file.filename,
        original_name: file.originalname,
        mime_type: file.mimetype,
        media_type: mediaType,
        size_bytes: file.size,
        url,
      },
    });
  }

  const title =
    typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim() : file.originalname;
  const description =
    typeof req.body?.description === "string" && req.body.description.trim() ? req.body.description.trim() : null;
  const sport = typeof req.body?.sport === "string" && req.body.sport.trim() ? req.body.sport.trim() : null;
  let matchId = typeof req.body?.match_id === "string" && req.body.match_id.trim() ? req.body.match_id.trim() : null;
  if (matchId) {
    const exists = db.prepare("SELECT 1 FROM matches WHERE id = ?").get(matchId);
    if (!exists) matchId = null;
  }
  const taggedPlayers = parseTags(req.body?.tagged_players);

  db.prepare(
    `INSERT INTO media_assets (original_name, stored_name, mime_type, media_type, size_bytes, url, title, description, sport, match_id, tagged_players, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    file.originalname,
    file.filename,
    file.mimetype,
    mediaType,
    file.size,
    url,
    title,
    description,
    sport,
    matchId,
    JSON.stringify(taggedPlayers),
    user.id,
  );

  const inserted = db.prepare("SELECT id FROM media_assets WHERE stored_name = ?").get(file.filename) as { id: string };
  emitChange("media_assets");
  res.json({
    data: {
      id: inserted.id,
      original_name: file.originalname,
      title,
      description,
      sport,
      match_id: matchId,
      tagged_players: taggedPlayers,
      mime_type: file.mimetype,
      media_type: mediaType,
      size_bytes: file.size,
      url,
      uploaded_by: user.id,
      uploader_name: user.full_name,
    },
  });
});

mediaRouter.patch("/:id", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (user.roles.includes("guest")) {
    return res.status(403).json({ error: { message: "Myhman tertibinde üýtgedip bolmaýar." } });
  }
  const row = db.prepare("SELECT id, uploaded_by FROM media_assets WHERE id = ?").get(req.params.id) as
    | { id: string; uploaded_by: string }
    | undefined;
  if (!row) return res.status(404).json({ error: { message: "Faýl tapylmady." } });
  const isStaff = user.roles.includes("admin") || user.roles.includes("coach");
  if (!isStaff && row.uploaded_by !== user.id) {
    return res.status(403).json({ error: { message: "Diňe awtor ýa-da admin üýtgedip biler." } });
  }
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      sport: z.string().trim().max(40).nullable().optional(),
      match_id: z.string().trim().max(64).nullable().optional(),
      tagged_players: TagSchema.optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Nädogry maglumat." } });

  const d = parsed.data;
  let matchId = d.match_id ?? null;
  if (matchId) {
    const exists = db.prepare("SELECT 1 FROM matches WHERE id = ?").get(matchId);
    if (!exists) matchId = null;
  }

  db.prepare(
    `UPDATE media_assets
     SET title = COALESCE(?, title),
         description = ?,
         sport = ?,
         match_id = ?,
         tagged_players = COALESCE(?, tagged_players)
     WHERE id = ?`,
  ).run(
    d.title ?? null,
    d.description ?? null,
    d.sport ?? null,
    matchId,
    d.tagged_players ? JSON.stringify(d.tagged_players) : null,
    req.params.id,
  );
  emitChange("media_assets");
  res.json({ ok: true });
});

mediaRouter.delete("/:id", (req, res) => {
  const user = res.locals.user as AuthedUser;
  if (user.roles.includes("guest")) {
    return res.status(403).json({ error: { message: "Myhman tertibinde pozup bolmaýar." } });
  }
  const row = db
    .prepare("SELECT stored_name, uploaded_by FROM media_assets WHERE id = ?")
    .get(req.params.id) as { stored_name: string; uploaded_by: string } | undefined;
  if (!row) return res.status(404).json({ error: { message: "Faýl tapylmady." } });
  const isStaff = user.roles.includes("admin") || user.roles.includes("coach");
  if (!isStaff && row.uploaded_by !== user.id) {
    return res.status(403).json({ error: { message: "Diňe awtor ýa-da admin pozup biler." } });
  }
  db.prepare("DELETE FROM media_assets WHERE id = ?").run(req.params.id);
  if (!row.stored_name.startsWith("seed_")) {
    try {
      fs.unlinkSync(path.join(uploadDir, row.stored_name));
    } catch {
      /* ignore */
    }
  }
  emitChange("media_assets");
  res.json({ ok: true });
});
