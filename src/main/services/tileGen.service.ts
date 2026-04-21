import { Worker } from 'worker_threads'
import path from 'path'
import fs from 'fs'
import Database from 'better-sqlite3'
import * as shapefile from 'shapefile'
import proj4 from 'proj4'
import type { BrowserWindow } from 'electron'
import { getDb } from '../db/connection'
import { getSettings } from './settings.service'
import type { FeatureCollection, Feature, Geometry } from 'geojson'

function reprojectGeometry(geom: Geometry, fromProj: string): Geometry {
  const rr = (coords: number[][]) => {
    const convert = proj4(fromProj, 'EPSG:4326')
    return coords.map((c) => convert.forward(c))
  }
  switch (geom.type) {
    case 'Point': return { ...geom, coordinates: proj4(fromProj, 'EPSG:4326').forward(geom.coordinates as number[]) }
    case 'MultiPoint': case 'LineString': return { ...geom, coordinates: rr(geom.coordinates as number[][]) }
    case 'Polygon': case 'MultiLineString': return { ...geom, coordinates: (geom.coordinates as number[][][]).map(rr) }
    case 'MultiPolygon': return { ...geom, coordinates: (geom.coordinates as number[][][][]).map((p) => p.map(rr)) }
    default: return geom
  }
}

function gpkgBlobToWkb(blob: Buffer): Buffer | null {
  if (blob[0] !== 0x47 || blob[1] !== 0x50) return null
  const envelopeBytes = [0, 32, 48, 48, 64][(blob[3] >> 1) & 0x07] ?? 0
  return blob.slice(8 + envelopeBytes)
}

async function datasetToGeoJSON(filePath: string): Promise<FeatureCollection> {
  const ext = path.extname(filePath).toLowerCase()
  let features: Feature[] = []

  if (ext === '.geojson' || ext === '.json') {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as FeatureCollection
    features = raw.features ?? []
  } else if (ext === '.shp') {
    const dbfPath = filePath.replace(/\.shp$/i, '.dbf')
    const prjPath = filePath.replace(/\.shp$/i, '.prj')
    const source = await shapefile.open(filePath, fs.existsSync(dbfPath) ? dbfPath : undefined)
    let r = await source.read()
    while (!r.done) { features.push(r.value as Feature); r = await source.read() }
    if (fs.existsSync(prjPath)) {
      const prj = fs.readFileSync(prjPath, 'utf-8').trim()
      const first = features[0]?.geometry
      if (first) {
        const c = first.type === 'Point' ? (first as GeoJSON.Point).coordinates : ((first as GeoJSON.LineString).coordinates ?? [])[0]
        if (c && (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90)) {
          features = features.map((f) => ({ ...f, geometry: f.geometry ? reprojectGeometry(f.geometry, prj) : f.geometry }))
        }
      }
    }
  } else if (ext === '.gpkg') {
    const wkx = await import('wkx')
    const db = new Database(filePath, { readonly: true })
    try {
      const content = db.prepare(`SELECT table_name, srs_id FROM gpkg_contents WHERE data_type='features' LIMIT 1`).get() as { table_name: string; srs_id: number } | undefined
      if (content) {
        const geomColRow = db.prepare(`SELECT column_name FROM gpkg_geometry_columns WHERE table_name=?`).get(content.table_name) as { column_name: string } | undefined
        const geomCol = geomColRow?.column_name ?? 'geom'
        const srsRow = db.prepare(`SELECT definition FROM gpkg_spatial_ref_sys WHERE srs_id=?`).get(content.srs_id) as { definition: string } | undefined
        const prjDef = srsRow?.definition && srsRow.definition !== 'undefined' ? srsRow.definition : null
        const reproject = content.srs_id !== 4326 && content.srs_id !== 0 && prjDef !== null
        const rows = db.prepare(`SELECT * FROM "${content.table_name}"`).all() as Record<string, unknown>[]
        features = rows.map((row) => {
          const props = Object.fromEntries(Object.entries(row).filter(([k]) => k !== geomCol && k !== 'fid'))
          const blob = row[geomCol] as Buffer | null
          let geometry: Geometry | null = null
          if (blob) {
            try {
              const wkbBuf = gpkgBlobToWkb(blob)
              if (wkbBuf) {
                const parsed = wkx.Geometry.parse(wkbBuf).toGeoJSON() as Geometry
                geometry = reproject ? reprojectGeometry(parsed, prjDef!) : parsed
              }
            } catch { /* skip */ }
          }
          return { type: 'Feature', geometry: geometry!, properties: props }
        })
      }
    } finally {
      db.close()
    }
  }

  return { type: 'FeatureCollection', features }
}

export async function generateTiles(id: string, mainWindow: BrowserWindow): Promise<void> {
  const db = getDb()
  const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  if (!row) throw new Error('Dataset not found')

  const settings = getSettings()
  const mbtilesPath = path.join(settings.storagePath, 'datasets', id, `${id}.mbtiles`)

  // Remove existing mbtiles if re-generating
  if (fs.existsSync(mbtilesPath)) fs.rmSync(mbtilesPath)

  const geojson = await datasetToGeoJSON(row.file_path as string)

  const workerPath = path.join(__dirname, 'tileGenWorker.js')
  const worker = new Worker(workerPath, {
    workerData: {
      geojson,
      mbtilesPath,
      minZoom: 0,
      maxZoom: 14,
      layerName: row.name as string,
    },
  })

  return new Promise((resolve, reject) => {
    worker.on('message', (msg: { type: string; percent?: number; message?: string }) => {
      if (msg.type === 'progress') {
        mainWindow.webContents.send('tiles:generationProgress', {
          datasetId: id,
          percent: msg.percent ?? 0,
          status: 'generating',
        })
      } else if (msg.type === 'done') {
        db.prepare(
          "UPDATE datasets SET tile_status='ready', mbtiles_path=?, updated_at=datetime('now') WHERE id=?"
        ).run(mbtilesPath, id)
        mainWindow.webContents.send('tiles:generationProgress', {
          datasetId: id,
          percent: 100,
          status: 'ready',
        })
        resolve()
      } else if (msg.type === 'error') {
        reject(new Error(msg.message))
      }
    })

    worker.on('error', reject)
    worker.on('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker exited with code ${code}`))
    })
  })
}
