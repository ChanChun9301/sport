import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { Router } from "express";
import { requireAuth, type AuthedUser } from "./auth";
import { db } from "./db";
import { emitChange } from "./events";

export const mediaRouter = Router();
const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const allowed = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"]);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()),
});
const uploader = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, allowed.has(file.mimetype)),
});

mediaRouter.use(requireAuth);
mediaRouter.get("/", (_req, res) => {
  const rows = db.prepare("SELECT id, original_name, mime_type, media_type, size_bytes, url, created_at FROM media_assets ORDER BY created_at DESC").all();
  res.json({ data: rows });
});
mediaRouter.post("/upload", uploader.single("file"), (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: { message: "PNG, JPG, WEBP, GIF ýa-da MP4/WEBM wideony saýlaň." } });
  const user = res.locals.user as AuthedUser;
  const mediaType = file.mimetype.startsWith("image/") ? "image" : "video";
  const url = `/uploads/${file.filename}`;
  db.prepare("INSERT INTO media_assets (original_name, stored_name, mime_type, media_type, size_bytes, url, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)").run(file.originalname, file.filename, file.mimetype, mediaType, file.size, url, user.id);
  const inserted = db.prepare("SELECT id FROM media_assets WHERE stored_name = ?").get(file.filename) as { id: string };
  emitChange("media_assets");
  res.json({ data: { id: inserted.id, original_name: file.originalname, mime_type: file.mimetype, media_type: mediaType, size_bytes: file.size, url } });
});
mediaRouter.delete("/:id", (req, res) => {
  const row = db.prepare("SELECT stored_name FROM media_assets WHERE id = ?").get(req.params.id) as { stored_name: string } | undefined;
  if (!row) return res.status(404).json({ error: { message: "Faýl tapylmady." } });
  db.prepare("DELETE FROM media_assets WHERE id = ?").run(req.params.id);
  try { fs.unlinkSync(path.join(uploadDir, row.stored_name)); } catch {}
  emitChange("media_assets");
  res.json({ ok: true });
});
