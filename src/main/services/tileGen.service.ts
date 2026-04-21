import { Worker } from 'worker_threads'
import path from 'path'
import fs from 'fs'
import type { BrowserWindow } from 'electron'
import { getDb } from '../db/connection'
import { getSettings } from './settings.service'
import gdal from 'gdal-async'
import type { FeatureCollection } from 'geojson'

async function datasetToGeoJSON(filePath: string): Promise<FeatureCollection> {
  const ds = await gdal.openAsync(filePath)
  try {
    const layer = ds.layers.get(0)
    if (!layer) throw new Error('No layer found')

    const features: FeatureCollection['features'] = []

    for (const feature of layer.features) {
      if (!feature.getGeometry()) continue
      const geom = feature.getGeometry()!

      // Reproject to WGS84 if needed
      if (layer.srs) {
        const wgs84 = gdal.SpatialReference.fromEPSG(4326)
        if (!layer.srs.isSame(wgs84)) {
          geom.transformTo(wgs84)
        }
      }

      const geojsonGeom = JSON.parse(geom.toJSON())
      const props: Record<string, unknown> = {}
      for (let i = 0; i < layer.fields.count(); i++) {
        const field = layer.fields.get(i)
        props[field.name] = feature.fields.get(i)
      }

      features.push({ type: 'Feature', geometry: geojsonGeom, properties: props })
    }

    return { type: 'FeatureCollection', features }
  } finally {
    ds.close()
  }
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
