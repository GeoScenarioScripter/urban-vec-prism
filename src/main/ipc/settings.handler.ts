import { ipcMain } from 'electron'
import { getSettings, updateSettings } from '../services/settings.service'
import type { AppSettings } from '../../shared/types'

export function registerSettingsHandlers(): void {
  ipcMain.handle('settings:get', (): AppSettings => {
    return getSettings()
  })

  ipcMain.handle('settings:update', (_, partial: Partial<AppSettings>): AppSettings => {
    return updateSettings(partial)
  })

  ipcMain.handle('settings:testPg', async (): Promise<{ success: boolean; error?: string }> => {
    try {
      const { testPgConnection } = await import('../services/postgres.service')
      return await testPgConnection()
    } catch (e) {
      return { success: false, error: String(e) }
    }
  })
}
