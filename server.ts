import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { adminRouter } from "./server/admin";
import { attachUser, authRouter, requireAuth } from "./server/auth";
import { announcementsRouter, suggestionsRouter } from "./server/community";
import { PORT, DATABASE_PATH } from "./server/config";
import { closeDb } from "./server/db";
import { addClient } from "./server/events";
import { queryRouter } from "./server/query";
import { mediaRouter } from "./server/media";
import { seedInitialData } from "./server/seed";

function safeHost(raw: string | undefined): string {
  if (!raw) return "";
  try {
    return new URL(raw).host;
  } catch {
    return "";
  }
}

function isTrustedOrigin(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (req.headers.authorization?.startsWith("Bearer ")) return true;
  if (req.headers["x-requested-with"] === "XMLHttpRequest") return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers["x-forwarded-host"] ?? "")
      .split(",")[0]
      .trim();
    const hostHeader = String(req.headers.host ?? "").trim();
    const appUrlHost = safeHost(process.env.APP_URL);

    const allowedHosts = [forwardedHost, hostHeader, appUrlHost].filter(Boolean);
    return allowedHosts.includes(originHost);
  } catch {
    return false;
  }
}

async function startServer() {
  await seedInitialData();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use(express.json({ limit: "2mb" }));

  app.use("/api", (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      if (!isTrustedOrigin(req)) {
        return res.status(403).json({ error: { message: "Origin rugsat berilmedi." } });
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
  app.use("/api/announcements", announcementsRouter);
  app.use("/api/suggestions", suggestionsRouter);

  const uploadDir = path.resolve(process.cwd(), "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  app.use(
    "/uploads",
    express.static(uploadDir, {
      maxAge: "7d",
      setHeaders: (res, filePath) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (path.extname(filePath).toLowerCase() === ".svg") {
          res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'");
        }
      },
    }),
  );

  app.get("/api/events", requireAuth, (_req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.write(": connected\n\n");
    addClient(res);
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: { message: "Tapylmady" } }));

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(path.join(dist, "index.html"))) {
      app.use(express.static(dist));
      app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
    }
  }

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: { message: "Faýl ölçegi 250 MB-dan uly bolmaly däl." } });
      }
      return res.status(400).json({ error: { message: "Faýl ýükleme talaby nädogry." } });
    }
    console.error(err);
    res.status(500).json({ error: { message: "Serwer ýalňyşlygy." } });
  });

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Sport ulgamy işleýär: http://0.0.0.0:${PORT} (SQLite: ${DATABASE_PATH})`);
  });

  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => {
      closeDb();
      process.exit(0);
    }, 5000).unref();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Serwer başlap bilmedi:", err);
  process.exit(1);
});
