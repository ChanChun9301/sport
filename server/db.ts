import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { DATABASE_PATH } from "./config";

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDb = new DatabaseSync(DATABASE_PATH);

rawDb.exec("PRAGMA journal_mode = WAL;");
rawDb.exec("PRAGMA foreign_keys = ON;");
rawDb.exec(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));

function normalizeParams(args: unknown[]): SQLInputValue[] {
  return args.map((v) => (v === undefined ? null : (v as SQLInputValue)));
}

export const db = {
  exec(sql: string) {
    rawDb.exec(sql);
  },
  prepare(sql: string) {
    const stmt = rawDb.prepare(sql);
    return {
      run(...args: unknown[]) {
        return stmt.run(...normalizeParams(args));
      },
      get(...args: unknown[]) {
        return stmt.get(...normalizeParams(args));
      },
      all(...args: unknown[]) {
        return stmt.all(...normalizeParams(args));
      },
    };
  },
  transaction<T>(fn: () => T): () => T {
    return () => {
      rawDb.exec("BEGIN IMMEDIATE");
      try {
        const result = fn();
        rawDb.exec("COMMIT");
        return result;
      } catch (err) {
        try {
          rawDb.exec("ROLLBACK");
        } catch {
          /* ignore */
        }
        throw err;
      }
    };
  },
};

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition};`);
  }
}

// Safe additive migrations for existing SQLite databases
ensureColumn("profiles", "avatar_url", "TEXT");
ensureColumn("profiles", "phone", "TEXT");
ensureColumn("profiles", "faculty", "TEXT");
ensureColumn("profiles", "bio", "TEXT");
ensureColumn("profiles", "favorite_sport", "TEXT");
ensureColumn("media_assets", "title", "TEXT");
ensureColumn("media_assets", "description", "TEXT");
ensureColumn("media_assets", "sport", "TEXT");
ensureColumn("media_assets", "match_id", "TEXT REFERENCES matches(id) ON DELETE SET NULL");
ensureColumn("media_assets", "tagged_players", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("app_settings", "sport_modes", "TEXT NOT NULL DEFAULT '{}'");
ensureColumn("app_settings", "season_statuses", "TEXT NOT NULL DEFAULT '{}'");
ensureColumn("teams", "sports", `TEXT NOT NULL DEFAULT '["voleybol","mini_futbol","shashka","kusht","stol_tennis"]'`);
ensureColumn("teams", "description", "TEXT");
ensureColumn("teams", "rating", "INTEGER NOT NULL DEFAULT 1000");
ensureColumn("team_players", "sport", "TEXT NOT NULL DEFAULT 'voleybol'");
ensureColumn("team_players", "rating", "INTEGER NOT NULL DEFAULT 1000");
ensureColumn("individual_registrations", "rating", "INTEGER NOT NULL DEFAULT 1000");
ensureColumn("matches", "season", "TEXT NOT NULL DEFAULT '2025/2026'");
db.exec("CREATE INDEX IF NOT EXISTS idx_matches_season ON matches (season);");

// Upgrade legacy teams CHECK constraint if still restricted to only 2 sports
const teamsMeta = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'teams'")
  .get() as { sql?: string } | undefined;

if (teamsMeta?.sql && teamsMeta.sql.includes("CHECK (sport IN ('voleybol','mini_futbol'))")) {
  rawDb.exec("PRAGMA foreign_keys = OFF;");
  try {
    rawDb.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE teams_new (
        id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        name        TEXT NOT NULL,
        sport       TEXT NOT NULL DEFAULT 'all',
        sports      TEXT NOT NULL DEFAULT '["voleybol","mini_futbol","shashka","kusht","stol_tennis"]',
        description TEXT,
        rating      INTEGER NOT NULL DEFAULT 1000,
        coach_id    TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
        created_by  TEXT NOT NULL,
        logo_url    TEXT,
        coach_name  TEXT,
        created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
      INSERT INTO teams_new (id, name, sport, sports, description, rating, coach_id, created_by, logo_url, coach_name, created_at, updated_at)
      SELECT id, name, sport,
             COALESCE(sports, '["voleybol","mini_futbol","shashka","kusht","stol_tennis"]'),
             description, COALESCE(rating, 1000), coach_id, created_by, logo_url, coach_name, created_at, updated_at
      FROM teams;
      DROP TABLE teams;
      ALTER TABLE teams_new RENAME TO teams;
      CREATE INDEX IF NOT EXISTS idx_teams_sport ON teams (sport);
      CREATE TRIGGER IF NOT EXISTS teams_updated_at AFTER UPDATE ON teams
      BEGIN UPDATE teams SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
      COMMIT;
    `);
  } catch (e) {
    try {
      rawDb.exec("ROLLBACK;");
    } catch {
      /* ignore */
    }
    console.error("Teams migration warning:", e);
  } finally {
    rawDb.exec("PRAGMA foreign_keys = ON;");
  }
}

export type Role = "admin" | "coach" | "player" | "guest";

export function getRoles(userId: string): Role[] {
  return (
    db.prepare("SELECT role FROM user_roles WHERE user_id = ?").all(userId) as { role: Role }[]
  ).map((r) => r.role);
}

export function preferredRole(roles: Role[]): Role | null {
  return roles.includes("admin")
    ? "admin"
    : roles.includes("coach")
      ? "coach"
      : roles.includes("player")
        ? "player"
        : roles.includes("guest")
          ? "guest"
          : null;
}

export function adminExists(): boolean {
  return !!db.prepare("SELECT 1 FROM user_roles WHERE role = 'admin' LIMIT 1").get();
}
