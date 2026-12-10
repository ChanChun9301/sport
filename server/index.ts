import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import express from "express";
import { adminRouter } from "./admin";
import { attachUser, authRouter, createUserWithRole, requireAuth, usernameSchema } from "./auth";
import { PORT, DATABASE_PATH } from "./config";
import { db } from "./db";
import { addClient } from "./events";
import { queryRouter } from "./query";
import { mediaRouter } from "./media";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", "loopback");
app.use(express.json({ limit: "1mb" }));

// CSRF: başga saýtdan gelýän üýtgediji haýyşlary ret edýäris
app.use("/api", (req, res, next) => {
  if (req.method !== "GET" && req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) {
        return res.status(403).json({ error: { message: "Origin rugsat berilmedi." } });
      }
    } catch {
      return res.status(403).json({ error: { message: "Origin nädogry." } });
    }
  }
  next();
});
app.use("/api", attachUser);

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api/db", queryRouter);
app.use("/api/media", mediaRouter);
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads"), { maxAge: "7d", immutable: true }));

// Realtime (SSE)
app.get("/api/events", requireAuth, (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  res.flushHeaders();
  res.write(": connected\n\n");
  addClient(res);
});

app.use("/api", (_req, res) => res.status(404).json({ error: { message: "Tapylmady" } }));

// Önümçilik: build edilen frontend-i hem şu serwer bersin
const dist = path.resolve(process.cwd(), "dist");
if (fs.existsSync(path.join(dist, "index.html"))) {
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: { message: "Serwer ýalňyşlygy." } });
});

// Ilkinji başlatmada admin ulanyjy döretmek (ADMIN_USERNAME / ADMIN_PASSWORD berilen bolsa)
async function seedAdmin() {
  const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  const count = (db.prepare("SELECT COUNT(*) AS n FROM auth_users").get() as { n: number }).n;
  if (count > 0 || !ADMIN_USERNAME || !ADMIN_PASSWORD) return;
  const username = usernameSchema.parse(ADMIN_USERNAME);
  createUserWithRole({
    username,
    full_name: process.env.ADMIN_FULL_NAME || username,
    password_hash: await bcrypt.hash(ADMIN_PASSWORD, 10),
    role: "admin",
  });
  console.log(`Admin ulanyjy döredildi: ${username}`);
}

seedAdmin().then(() => {
  app.listen(PORT, () => {
    console.log(`API: http://localhost:${PORT}  (SQLite: ${DATABASE_PATH})`);
  });
});
