import type Database from 'better-sqlite3'

export function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS datasets (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      file_path     TEXT NOT NULL,
      file_size     INTEGER NOT NULL,
      format        TEXT NOT NULL,
      bbox_west     REAL,
      bbox_south    REAL,
      bbox_east     REAL,
      bbox_north    REAL,
      feature_count INTEGER,
      fields        TEXT,
      color         TEXT NOT NULL DEFAULT '#6b7280',
      mbtiles_path  TEXT,
      tile_status   TEXT NOT NULL DEFAULT 'pending',
      pg_table      TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
}
