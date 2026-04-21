import BetterSqlite3 from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import { initSchema } from './schema'
import { getSettings } from '../services/settings.service'

let _db: BetterSqlite3.Database | null = null

export function getDb(): BetterSqlite3.Database {
  if (_db) return _db
  const settings = getSettings()
  const dbPath = path.join(settings.storagePath, 'uvp.db')
  _db = new BetterSqlite3(dbPath)
  _db.pragma('journal_mode = WAL')
  initSchema(_db)
  return _db
}

export function closeDb(): void {
  if (_db) {
    _db.close()
    _db = null
  }
}

export function getDefaultStoragePath(): string {
  return app.getPath('userData')
}
