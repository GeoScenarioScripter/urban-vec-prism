import { ipcMain, BrowserWindow } from 'electron'
import { getDb } from '../db/connection'
import type { TileStatus } from '../../shared/types'

let tileServerPort: number | null = null

export function setTileServerPort(port: number): void {
  tileServerPort = port
}

export function registerTilesHandlers(mainWindow: BrowserWindow): void {
  ipcMain.handle('tiles:getServerPort', (): number | null => tileServerPort)

  ipcMain.handle('tiles:getStatus', (_, id: string): TileStatus | null => {
    const db = getDb()
    const row = db.prepare('SELECT tile_status FROM datasets WHERE id = ?').get(id) as
      | { tile_status: TileStatus }
      | undefined
    return row?.tile_status ?? null
  })

  ipcMain.handle(
    'tiles:generate',
    async (_, id: string): Promise<{ id: string; status: TileStatus } | { error: string }> => {
      try {
        const db = getDb()
        const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as
          | Record<string, unknown>
          | undefined
        if (!row) return { error: 'Dataset not found' }

        db.prepare("UPDATE datasets SET tile_status='generating', updated_at=datetime('now') WHERE id=?").run(id)
        mainWindow.webContents.send('tiles:generationProgress', {
          datasetId: id,
          percent: 0,
          status: 'generating',
        })

        const { generateTiles } = await import('../services/tileGen.service')
        generateTiles(id, mainWindow).catch((e) => {
          db.prepare("UPDATE datasets SET tile_status='error', updated_at=datetime('now') WHERE id=?").run(id)
          mainWindow.webContents.send('tiles:generationProgress', {
            datasetId: id,
            percent: 0,
            status: 'error',
            error: String(e),
          })
        })

        return { id, status: 'generating' }
      } catch (e) {
        return { error: String(e) }
      }
    }
  )
}
