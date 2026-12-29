CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES players(id), created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player_id);
CREATE TABLE IF NOT EXISTS runs (player_id INTEGER PRIMARY KEY REFERENCES players(id), rev INTEGER NOT NULL, data TEXT, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES players(id), key TEXT NOT NULL, score INTEGER NOT NULL, mission INTEGER NOT NULL, season INTEGER NOT NULL, version TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(player_id,key));
CREATE INDEX IF NOT EXISTS scores_created ON scores(created);
CREATE INDEX IF NOT EXISTS scores_season ON scores(season,score);
CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, n INTEGER NOT NULL);
-- v0.10.24 (additive): score builds ("Details" on the leaderboard) and automatic run logs
CREATE TABLE IF NOT EXISTS score_builds (player_id INTEGER NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(player_id,key));
CREATE TABLE IF NOT EXISTS run_logs (run TEXT PRIMARY KEY, device TEXT NOT NULL, player_id INTEGER, version TEXT NOT NULL, status TEXT NOT NULL, log TEXT NOT NULL, reported INTEGER NOT NULL DEFAULT 0, note TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS run_logs_updated ON run_logs(updated);
CREATE INDEX IF NOT EXISTS run_logs_reported ON run_logs(reported, updated);
CREATE INDEX IF NOT EXISTS run_logs_device ON run_logs(device);
CREATE TABLE IF NOT EXISTS mission_builds (run TEXT NOT NULL, mission INTEGER NOT NULL, attempt INTEGER NOT NULL, player_id INTEGER, device TEXT NOT NULL, version TEXT NOT NULL, score INTEGER NOT NULL, target INTEGER NOT NULL, cleared INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(run,mission,attempt));
CREATE INDEX IF NOT EXISTS mission_builds_version ON mission_builds(version, mission);
CREATE INDEX IF NOT EXISTS mission_builds_score ON mission_builds(cleared, score);
CREATE INDEX IF NOT EXISTS mission_builds_player ON mission_builds(player_id);
-- v0.12.0 (additive): the Infinite board. One row per player and run: the highest Infinite mission cleared (13+) and the score on it
CREATE TABLE IF NOT EXISTS infinite_scores (player_id INTEGER NOT NULL REFERENCES players(id), run TEXT NOT NULL, mission INTEGER NOT NULL, score INTEGER NOT NULL, season INTEGER NOT NULL, version TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(player_id,run));
CREATE INDEX IF NOT EXISTS infinite_scores_season ON infinite_scores(season, mission, score);
