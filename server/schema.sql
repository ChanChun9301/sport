-- Sport Ulgamy — SQLite shema
CREATE TABLE IF NOT EXISTS auth_users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_users_username_key ON auth_users (lower(username));

CREATE TABLE IF NOT EXISTS profiles (
  id             TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
  full_name      TEXT NOT NULL DEFAULT '',
  username       TEXT NOT NULL,
  avatar_url     TEXT,
  phone          TEXT,
  faculty        TEXT,
  department     TEXT,
  team_name      TEXT,
  bio            TEXT,
  favorite_sport TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key ON profiles (lower(username));

CREATE TABLE IF NOT EXISTS user_roles (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id    TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('admin','coach','player')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS teams (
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
CREATE INDEX IF NOT EXISTS idx_teams_sport ON teams (sport);

CREATE TABLE IF NOT EXISTS team_players (
  id             TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  team_id        TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  sport          TEXT NOT NULL DEFAULT 'voleybol',
  full_name      TEXT NOT NULL,
  jersey_number  INTEGER,
  position       TEXT,
  group_name     TEXT,
  photo_url      TEXT,
  rating         INTEGER NOT NULL DEFAULT 1000,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','former')),
  seasons_played TEXT,
  left_season    TEXT,
  faculty        TEXT,
  birth_year     INTEGER,
  phone          TEXT,
  height_cm      INTEGER,
  weight_kg      INTEGER,
  bio            TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_team_players_team ON team_players (team_id);

CREATE TABLE IF NOT EXISTS individual_registrations (
  id             TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  sport          TEXT NOT NULL CHECK (sport IN ('shashka','kusht','stol_tennis')),
  full_name      TEXT NOT NULL,
  player_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
  notes          TEXT,
  rating         INTEGER NOT NULL DEFAULT 1000,
  registered_by  TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_individual_sport ON individual_registrations (sport);

CREATE TABLE IF NOT EXISTS matches (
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
CREATE INDEX IF NOT EXISTS idx_matches_sport_date ON matches (sport, match_date, match_time);

CREATE TABLE IF NOT EXISTS venues (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'zal',
  location   TEXT,
  capacity   INTEGER,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
  id                     TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  singleton              INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1),
  institute_name         TEXT NOT NULL DEFAULT 'Sport Ulgamy',
  season                 TEXT NOT NULL DEFAULT '2025/2026',
  contact_email          TEXT,
  contact_phone          TEXT,
  address                TEXT,
  logo_url               TEXT,
  match_duration_minutes INTEGER NOT NULL DEFAULT 60,
  volleyball_best_of     INTEGER NOT NULL DEFAULT 5,
  table_tennis_best_of   INTEGER NOT NULL DEFAULT 5,
  league_rules           TEXT,
  sport_modes            TEXT NOT NULL DEFAULT '{}',
  season_statuses        TEXT NOT NULL DEFAULT '{}',
  updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS media_assets (
  id             TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  original_name  TEXT NOT NULL,
  stored_name    TEXT NOT NULL UNIQUE,
  mime_type      TEXT NOT NULL,
  media_type     TEXT NOT NULL CHECK (media_type IN ('image','video')),
  size_bytes     INTEGER NOT NULL,
  url            TEXT NOT NULL,
  title          TEXT,
  description    TEXT,
  sport          TEXT,
  match_id       TEXT REFERENCES matches(id) ON DELETE SET NULL,
  tagged_players TEXT NOT NULL DEFAULT '[]',
  uploaded_by    TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  sport       TEXT,
  match_date  TEXT,
  venue       TEXT,
  priority    TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','important','urgent')),
  pinned      INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS suggestions (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id     TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  team_id     TEXT REFERENCES teams(id) ON DELETE SET NULL,
  sport       TEXT,
  subject     TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','answered','closed')),
  admin_reply TEXT,
  replied_by  TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
  replied_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS season_awards (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  season      TEXT NOT NULL,
  sport       TEXT NOT NULL DEFAULT 'all',
  award_title TEXT NOT NULL,
  player_id   TEXT,
  player_name TEXT NOT NULL,
  team_id     TEXT REFERENCES teams(id) ON DELETE SET NULL,
  team_name   TEXT,
  notes       TEXT,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_season_awards_season ON season_awards (season, sport);

CREATE TABLE IF NOT EXISTS seasons (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name        TEXT NOT NULL UNIQUE,
  start_date  TEXT,
  end_date    TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')),
  is_current  INTEGER NOT NULL DEFAULT 0,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_seasons_name ON seasons (name);

CREATE TABLE IF NOT EXISTS holidays (
  id                TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name              TEXT NOT NULL UNIQUE,
  holiday_date      TEXT,
  default_sport     TEXT NOT NULL DEFAULT 'voleybol',
  custom_sport_name TEXT,
  description       TEXT,
  active            INTEGER NOT NULL DEFAULT 1,
  created_by        TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_holidays_name ON holidays (name);

CREATE TRIGGER IF NOT EXISTS teams_updated_at AFTER UPDATE ON teams
BEGIN UPDATE teams SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS matches_updated_at AFTER UPDATE ON matches
BEGIN UPDATE matches SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS venues_updated_at AFTER UPDATE ON venues
BEGIN UPDATE venues SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS app_settings_updated_at AFTER UPDATE ON app_settings
BEGIN UPDATE app_settings SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS announcements_updated_at AFTER UPDATE ON announcements
BEGIN UPDATE announcements SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS suggestions_updated_at AFTER UPDATE ON suggestions
BEGIN UPDATE suggestions SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS seasons_updated_at AFTER UPDATE ON seasons
BEGIN UPDATE seasons SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS holidays_updated_at AFTER UPDATE ON holidays
BEGIN UPDATE holidays SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

INSERT OR IGNORE INTO app_settings (singleton) VALUES (1);

INSERT INTO venues (name, kind, location, capacity)
SELECT 'Esasy sport zaly', 'zal', 'Baş bina, 1-nji gat', 450
WHERE NOT EXISTS (SELECT 1 FROM venues);

INSERT INTO venues (name, kind, location, capacity)
SELECT 'Kiçi-futbol meýdançasy', 'meydança', 'Daşarky meýdança', 300
WHERE (SELECT COUNT(*) FROM venues) = 1;

INSERT INTO venues (name, kind, location, capacity)
SELECT 'Stol tennisi otagy', 'stol', '2-nji gat, 204-nji otag', 80
WHERE (SELECT COUNT(*) FROM venues) = 2;
