import { ipcMain, dialog } from 'electron'

export function registerDialogHandlers(): void {
  ipcMain.handle(
    'dialog:openFile',
    async (): Promise<{ filePath: string | null }> => {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [
          { name: 'Geodata', extensions: ['zip', 'geojson', 'gpkg', 'json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })
      return { filePath: result.canceled ? null : result.filePaths[0] }
    }
  )
}
