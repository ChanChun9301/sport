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
ensureColumn("profiles", "department", "TEXT");
ensureColumn("profiles", "team_name", "TEXT");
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
ensureColumn("team_players", "status", "TEXT NOT NULL DEFAULT 'active'");
ensureColumn("team_players", "seasons_played", "TEXT");
ensureColumn("team_players", "left_season", "TEXT");
ensureColumn("team_players", "faculty", "TEXT");
ensureColumn("team_players", "birth_year", "INTEGER");
ensureColumn("team_players", "phone", "TEXT");
ensureColumn("team_players", "height_cm", "INTEGER");
ensureColumn("team_players", "weight_kg", "INTEGER");
ensureColumn("team_players", "bio", "TEXT");
db.exec("CREATE INDEX IF NOT EXISTS idx_team_players_status ON team_players (team_id, status);");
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

// Upgrade legacy matches CHECK constraint so holiday competitions can use custom sports (Estafeta, Ylgaw, etc.)
const matchesMeta = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'matches'")
  .get() as { sql?: string } | undefined;

if (matchesMeta?.sql && matchesMeta.sql.includes("CHECK (sport IN ('voleybol','mini_futbol','shashka','kusht','stol_tennis'))")) {
  rawDb.exec("PRAGMA foreign_keys = OFF;");
  try {
    rawDb.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE matches_new (
        id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        sport            TEXT NOT NULL,
        season           TEXT NOT NULL DEFAULT '2025/2026',
        round_number     INTEGER NOT NULL DEFAULT 1,
        team1_id         TEXT REFERENCES teams(id) ON DELETE CASCADE,
        team2_id         TEXT REFERENCES teams(id) ON DELETE CASCADE,
        player1_id       TEXT REFERENCES individual_registrations(id) ON DELETE CASCADE,
        player2_id       TEXT REFERENCES individual_registrations(id) ON DELETE CASCADE,
        match_date       TEXT NOT NULL,
        match_time       TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 60,
        venue            TEXT NOT NULL,
        referee          TEXT,
        status           TEXT NOT NULL DEFAULT 'planned',
        score1           INTEGER,
        score2           INTEGER,
        notes            TEXT,
        details          TEXT NOT NULL DEFAULT '{}',
        created_by       TEXT NOT NULL,
        created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
      INSERT INTO matches_new (
        id, sport, season, round_number, team1_id, team2_id, player1_id, player2_id,
        match_date, match_time, duration_minutes, venue, referee, status, score1, score2,
        notes, details, created_by, created_at, updated_at
      )
      SELECT
        id, sport, COALESCE(season, '2025/2026'), round_number, team1_id, team2_id, player1_id, player2_id,
        match_date, match_time, duration_minutes, venue, referee, status, score1, score2,
        notes, COALESCE(details, '{}'), created_by, created_at, updated_at
      FROM matches;
      DROP TABLE matches;
      ALTER TABLE matches_new RENAME TO matches;
      CREATE INDEX IF NOT EXISTS idx_matches_sport_date ON matches (sport, match_date, match_time);
      CREATE INDEX IF NOT EXISTS idx_matches_season ON matches (season);
      CREATE TRIGGER IF NOT EXISTS matches_updated_at AFTER UPDATE ON matches
      BEGIN UPDATE matches SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
      COMMIT;
    `);
  } catch (e) {
    try {
      rawDb.exec("ROLLBACK;");
    } catch {
      /* ignore */
    }
    console.error("Matches migration warning:", e);
  } finally {
    rawDb.exec("PRAGMA foreign_keys = ON;");
  }
}

// Ensure no legacy orphaned foreign keys exist after migrations
function repairForeignKeyIntegrity() {
  const issues = db.prepare("PRAGMA foreign_key_check").all() as Array<{
    table: string;
    rowid: number;
    parent: string;
    fkid: number;
  }>;
  if (issues.length === 0) return;

  rawDb.exec("PRAGMA foreign_keys = OFF;");
  try {
    rawDb.exec(`
      BEGIN IMMEDIATE;
      UPDATE teams SET coach_id = NULL WHERE coach_id IS NOT NULL AND coach_id NOT IN (SELECT id FROM auth_users);
      UPDATE individual_registrations SET player_user_id = NULL WHERE player_user_id IS NOT NULL AND player_user_id NOT IN (SELECT id FROM auth_users);
      UPDATE media_assets SET match_id = NULL WHERE match_id IS NOT NULL AND match_id NOT IN (SELECT id FROM matches);
      UPDATE suggestions SET team_id = NULL WHERE team_id IS NOT NULL AND team_id NOT IN (SELECT id FROM teams);
      UPDATE suggestions SET replied_by = NULL WHERE replied_by IS NOT NULL AND replied_by NOT IN (SELECT id FROM auth_users);
      UPDATE season_awards SET team_id = NULL WHERE team_id IS NOT NULL AND team_id NOT IN (SELECT id FROM teams);
      DELETE FROM user_roles WHERE user_id NOT IN (SELECT id FROM auth_users);
      DELETE FROM profiles WHERE id NOT IN (SELECT id FROM auth_users);
      DELETE FROM team_players WHERE team_id NOT IN (SELECT id FROM teams);
      DELETE FROM matches WHERE (team1_id IS NOT NULL AND team1_id NOT IN (SELECT id FROM teams))
         OR (team2_id IS NOT NULL AND team2_id NOT IN (SELECT id FROM teams))
         OR (player1_id IS NOT NULL AND player1_id NOT IN (SELECT id FROM individual_registrations))
         OR (player2_id IS NOT NULL AND player2_id NOT IN (SELECT id FROM individual_registrations));
      DELETE FROM suggestions WHERE user_id NOT IN (SELECT id FROM auth_users);
      COMMIT;
    `);
  } catch (err) {
    try {
      rawDb.exec("ROLLBACK;");
    } catch {
      /* ignore */
    }
    console.error("Foreign key repair warning:", err);
  } finally {
    rawDb.exec("PRAGMA foreign_keys = ON;");
  }
}

repairForeignKeyIntegrity();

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

export function closeDb() {
  try {
    rawDb.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    rawDb.close();
  } catch {
    /* ignore on shutdown */
  }
}
