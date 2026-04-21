import path from 'path'
import fs from 'fs'
import AdmZip from 'adm-zip'
import { nanoid } from 'nanoid'
import type { BrowserWindow } from 'electron'
import { getDb } from '../db/connection'
import { getSettings } from './settings.service'
import { extractMetadata } from './metadata.service'
import type { DatasetRecord, DatasetFormat } from '../../shared/types'

function datasetColor(id: string): string {
  const palette = [
    '#e63946', '#2a9d8f', '#e9c46a', '#f4a261', '#264653',
    '#6a4c93', '#1982c4', '#8ac926', '#ff595e', '#6a994e',
    '#457b9d', '#f77f00', '#4cc9f0', '#7b2d8b', '#2dc653',
    '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#118ab2',
  ]
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return palette[hash % palette.length]
}

function detectFormat(filePath: string): DatasetFormat {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.zip') return 'shp'
  if (ext === '.geojson' || ext === '.json') return 'geojson'
  if (ext === '.gpkg') return 'gpkg'
  throw new Error(`Unsupported file format: ${ext}`)
}

function push(mainWindow: BrowserWindow, id: string, stage: string, error?: string) {
  mainWindow.webContents.send('datasets:uploadProgress', { id, stage, error })
}

export async function uploadDataset(
  filePath: string,
  mainWindow: BrowserWindow
): Promise<DatasetRecord> {
  const id = nanoid()
  const format = detectFormat(filePath)
  const settings = getSettings()
  const destDir = path.join(settings.storagePath, 'datasets', id)
  fs.mkdirSync(destDir, { recursive: true })

  push(mainWindow, id, 'copying')

  let primaryFilePath: string

  if (format === 'shp') {
    // Extract zip
    push(mainWindow, id, 'extracting')
    const zip = new AdmZip(filePath)
    zip.extractAllTo(destDir, true)

    const shpFile = fs.readdirSync(destDir).find((f) => f.toLowerCase().endsWith('.shp'))
    if (!shpFile) throw new Error('No .shp file found in the zip archive')
    primaryFilePath = path.join(destDir, shpFile)
  } else {
    const destFile = path.join(destDir, path.basename(filePath))
    fs.copyFileSync(filePath, destFile)
    primaryFilePath = destFile
  }

  push(mainWindow, id, 'metadata')

  const meta = await extractMetadata(primaryFilePath)
  const color = datasetColor(id)
  const name = path.basename(primaryFilePath, path.extname(primaryFilePath))

  const db = getDb()
  db.prepare(`
    INSERT INTO datasets
      (id, name, file_path, file_size, format,
       bbox_west, bbox_south, bbox_east, bbox_north,
       feature_count, fields, color, tile_status)
    VALUES
      (?, ?, ?, ?, ?,
       ?, ?, ?, ?,
       ?, ?, ?, 'pending')
  `).run(
    id, name, primaryFilePath, meta.fileSize, format,
    meta.bbox?.west ?? null, meta.bbox?.south ?? null,
    meta.bbox?.east ?? null, meta.bbox?.north ?? null,
    meta.featureCount, JSON.stringify(meta.fields), color
  )

  // Optionally import into PostGIS
  if (settings.pgEnabled) {
    try {
      push(mainWindow, id, 'pg_import')
      const { importDatasetToPg } = await import('./postgres.service')
      const pgTable = await importDatasetToPg(primaryFilePath, id)
      db.prepare("UPDATE datasets SET pg_table=?, updated_at=datetime('now') WHERE id=?").run(pgTable, id)
    } catch (e) {
      // PG import failure is non-fatal — dataset is still saved locally
      console.error('PostGIS import failed:', e)
    }
  }

  push(mainWindow, id, 'done')

  const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as Record<string, unknown>
  return rowToDataset(row)
}

function rowToDataset(row: Record<string, unknown>): DatasetRecord {
  return {
    id: row.id as string,
    name: row.name as string,
    filePath: row.file_path as string,
    fileSize: row.file_size as number,
    format: row.format as DatasetFormat,
    bbox: row.bbox_west != null ? {
      west: row.bbox_west as number,
      south: row.bbox_south as number,
      east: row.bbox_east as number,
      north: row.bbox_north as number,
    } : null,
    featureCount: row.feature_count as number | null,
    fields: row.fields ? JSON.parse(row.fields as string) : [],
    color: row.color as string,
    mbtilesPath: row.mbtiles_path as string | null,
    tileStatus: row.tile_status as DatasetRecord['tileStatus'],
    pgTable: row.pg_table as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}
