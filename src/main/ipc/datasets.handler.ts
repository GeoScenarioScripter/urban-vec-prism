import { ipcMain, shell, BrowserWindow } from 'electron'
import path from 'path'
import fs from 'fs'
import { getDb } from '../db/connection'
import type { DatasetRecord } from '../../shared/types'

function rowToDataset(row: Record<string, unknown>): DatasetRecord {
  return {
    id: row.id as string,
    name: row.name as string,
    filePath: row.file_path as string,
    fileSize: row.file_size as number,
    format: row.format as DatasetRecord['format'],
    bbox:
      row.bbox_west != null
        ? {
            west: row.bbox_west as number,
            south: row.bbox_south as number,
            east: row.bbox_east as number,
            north: row.bbox_north as number,
          }
        : null,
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

export function registerDatasetsHandlers(mainWindow: BrowserWindow): void {
  ipcMain.handle('datasets:list', (): DatasetRecord[] => {
    const db = getDb()
    const rows = db.prepare('SELECT * FROM datasets ORDER BY created_at DESC').all()
    return rows.map((r) => rowToDataset(r as Record<string, unknown>))
  })

  ipcMain.handle('datasets:getById', (_, id: string): DatasetRecord | null => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id)
    return row ? rowToDataset(row as Record<string, unknown>) : null
  })

  ipcMain.handle(
    'datasets:upload',
    async (_, filePath: string): Promise<DatasetRecord | { error: string }> => {
      try {
        const { uploadDataset } = await import('../services/upload.service')
        return await uploadDataset(filePath, mainWindow)
      } catch (e) {
        return { error: String(e) }
      }
    }
  )

  ipcMain.handle('datasets:delete', async (_, id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const db = getDb()
      const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined
      if (!row) return { success: false, error: 'Dataset not found' }

      const dataset = rowToDataset(row)
      db.prepare('DELETE FROM datasets WHERE id = ?').run(id)

      // Drop PostGIS table if one was created
      if (dataset.pgTable) {
        try {
          const { dropDatasetFromPg } = await import('../services/postgres.service')
          await dropDatasetFromPg(dataset.pgTable)
        } catch (e) {
          console.error('Failed to drop PostGIS table:', e)
        }
      }

      const datasetDir = path.dirname(dataset.filePath)
      if (fs.existsSync(datasetDir)) {
        fs.rmSync(datasetDir, { recursive: true, force: true })
      }
      return { success: true }
    } catch (e) {
      return { success: false, error: String(e) }
    }
  })

  ipcMain.handle('datasets:openFolder', (_, id: string): void => {
    const db = getDb()
    const row = db.prepare('SELECT file_path FROM datasets WHERE id = ?').get(id) as
      | { file_path: string }
      | undefined
    if (row) shell.openPath(path.dirname(row.file_path))
  })

  ipcMain.handle('datasets:showFile', (_, id: string): void => {
    const db = getDb()
    const row = db.prepare('SELECT file_path FROM datasets WHERE id = ?').get(id) as
      | { file_path: string }
      | undefined
    if (row) shell.showItemInFolder(row.file_path)
  })
}
