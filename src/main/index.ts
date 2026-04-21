import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerSettingsHandlers } from './ipc/settings.handler'
import { registerDialogHandlers } from './ipc/dialog.handler'
import { registerDatasetsHandlers } from './ipc/datasets.handler'
import { registerTilesHandlers, setTileServerPort } from './ipc/tiles.handler'
import { getDb, closeDb } from './db/connection'

async function startTileServer(): Promise<void> {
  try {
    const { startTileServer: start } = await import('./services/tileServer.service')
    const port = await start()
    setTileServerPort(port)
  } catch {
    // Tile server is optional; app still works without it
  }
}

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.urban-vec-prism')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // Initialize DB eagerly (creates tables if needed)
  getDb()

  // Register IPC handlers (datasets/tiles need mainWindow for push events)
  const mainWindow = createWindow()
  registerSettingsHandlers()
  registerDialogHandlers()
  registerDatasetsHandlers(mainWindow)
  registerTilesHandlers(mainWindow)

  // Start the local tile HTTP server (non-blocking)
  startTileServer()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  closeDb()
  if (process.platform !== 'darwin') app.quit()
})
