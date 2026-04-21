import ElectronStore from 'electron-store'
const Store = (ElectronStore as unknown as { default: typeof ElectronStore }).default ?? ElectronStore
import { app } from 'electron'
import type { AppSettings } from '../../shared/types'

const defaultSettings: AppSettings = {
  storagePath: app.getPath('userData'),
  pgEnabled: false,
  pgHost: 'localhost',
  pgPort: 5432,
  pgDatabase: 'postgres',
  pgUser: 'postgres',
  pgPassword: '',
  tileThreshold: 10,
  mapTilerApiKey: '',
}

const store = new Store<AppSettings>({
  name: 'settings',
  defaults: defaultSettings,
})

export function getSettings(): AppSettings {
  return store.store as AppSettings
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  for (const [key, value] of Object.entries(partial)) {
    store.set(key, value)
  }
  return store.store as AppSettings
}
