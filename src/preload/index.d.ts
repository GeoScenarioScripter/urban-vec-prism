import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings,
  DatasetRecord,
  TileStatus,
  UploadProgressEvent,
  TileProgressEvent,
} from '../shared/types'

export interface AppAPI {
  settings: {
    get: () => Promise<AppSettings>
    update: (partial: Partial<AppSettings>) => Promise<AppSettings>
    testPg: () => Promise<{ success: boolean; error?: string }>
  }
  datasets: {
    list: () => Promise<DatasetRecord[]>
    upload: (filePath: string) => Promise<DatasetRecord | { error: string }>
    delete: (id: string) => Promise<{ success: boolean; error?: string }>
    getById: (id: string) => Promise<DatasetRecord | null>
    openFolder: (id: string) => Promise<void>
    showFile: (id: string) => Promise<void>
    onUploadProgress: (cb: (event: UploadProgressEvent) => void) => void
    offUploadProgress: () => void
  }
  tiles: {
    generate: (id: string) => Promise<{ id: string; status: TileStatus } | { error: string }>
    getServerPort: () => Promise<number | null>
    getStatus: (id: string) => Promise<TileStatus | null>
    onGenerationProgress: (cb: (event: TileProgressEvent) => void) => void
    offGenerationProgress: () => void
  }
  dialog: {
    openFile: () => Promise<{ filePath: string | null }>
  }
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: AppAPI
  }
}
