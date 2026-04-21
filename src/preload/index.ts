import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { AppSettings, DatasetRecord, TileStatus, UploadProgressEvent, TileProgressEvent } from '../shared/types'

const api = {
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
    update: (partial: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke('settings:update', partial),
    testPg: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('settings:testPg'),
  },
  datasets: {
    list: (): Promise<DatasetRecord[]> => ipcRenderer.invoke('datasets:list'),
    upload: (filePath: string): Promise<DatasetRecord | { error: string }> =>
      ipcRenderer.invoke('datasets:upload', filePath),
    delete: (id: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('datasets:delete', id),
    getById: (id: string): Promise<DatasetRecord | null> =>
      ipcRenderer.invoke('datasets:getById', id),
    openFolder: (id: string): Promise<void> => ipcRenderer.invoke('datasets:openFolder', id),
    showFile: (id: string): Promise<void> => ipcRenderer.invoke('datasets:showFile', id),
    onUploadProgress: (cb: (event: UploadProgressEvent) => void) => {
      ipcRenderer.on('datasets:uploadProgress', (_, e) => cb(e))
    },
    offUploadProgress: () => ipcRenderer.removeAllListeners('datasets:uploadProgress'),
  },
  tiles: {
    generate: (id: string): Promise<{ id: string; status: TileStatus } | { error: string }> =>
      ipcRenderer.invoke('tiles:generate', id),
    getServerPort: (): Promise<number | null> => ipcRenderer.invoke('tiles:getServerPort'),
    getStatus: (id: string): Promise<TileStatus | null> =>
      ipcRenderer.invoke('tiles:getStatus', id),
    onGenerationProgress: (cb: (event: TileProgressEvent) => void) => {
      ipcRenderer.on('tiles:generationProgress', (_, e) => cb(e))
    },
    offGenerationProgress: () => ipcRenderer.removeAllListeners('tiles:generationProgress'),
  },
  dialog: {
    openFile: (): Promise<{ filePath: string | null }> => ipcRenderer.invoke('dialog:openFile'),
  },
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
