export type DatasetFormat = 'shp' | 'geojson' | 'gpkg'

export type TileStatus = 'pending' | 'generating' | 'ready' | 'error'

export interface BBox {
  west: number
  south: number
  east: number
  north: number
}

export interface FieldInfo {
  name: string
  type: string
}

export interface DatasetRecord {
  id: string
  name: string
  filePath: string
  fileSize: number
  format: DatasetFormat
  bbox: BBox | null
  featureCount: number | null
  fields: FieldInfo[]
  color: string
  mbtilesPath: string | null
  tileStatus: TileStatus
  pgTable: string | null
  createdAt: string
  updatedAt: string
}

export interface AppSettings {
  storagePath: string
  pgEnabled: boolean
  pgHost: string
  pgPort: number
  pgDatabase: string
  pgUser: string
  pgPassword: string
  tileThreshold: number
  mapTilerApiKey: string
}

export interface UploadProgressEvent {
  id: string
  stage: 'copying' | 'extracting' | 'metadata' | 'done' | 'error'
  error?: string
}

export interface TileProgressEvent {
  datasetId: string
  percent: number
  status: TileStatus
  error?: string
}
