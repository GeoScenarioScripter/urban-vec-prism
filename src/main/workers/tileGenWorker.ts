import { parentPort, workerData } from 'worker_threads'
import BetterSqlite3 from 'better-sqlite3'
import zlib from 'zlib'

import cover from '@mapbox/tile-cover'
import vtpbf from 'vt-pbf'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const geojsonVt = require('geojson-vt')
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from 'geojson'

interface WorkerInput {
  geojson: FeatureCollection
  mbtilesPath: string
  minZoom: number
  maxZoom: number
  layerName: string
}

async function run() {
  const { geojson, mbtilesPath, minZoom, maxZoom, layerName } = workerData as WorkerInput

  const db = new BetterSqlite3(mbtilesPath)
  db.pragma('journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS tiles (
      zoom_level INTEGER,
      tile_column INTEGER,
      tile_row INTEGER,
      tile_data BLOB,
      PRIMARY KEY (zoom_level, tile_column, tile_row)
    );
    CREATE TABLE IF NOT EXISTS metadata (name TEXT PRIMARY KEY, value TEXT);
  `)

  const insertTile = db.prepare(
    'INSERT OR REPLACE INTO tiles (zoom_level, tile_column, tile_row, tile_data) VALUES (?, ?, ?, ?)'
  )

  const features = geojson.features.filter(
    (f): f is Feature<Geometry, GeoJsonProperties> => f.geometry != null
  )
  const totalZooms = maxZoom - minZoom + 1
  let zoomsDone = 0

  for (let z = minZoom; z <= maxZoom; z++) {
    const limits = { min_zoom: z, max_zoom: z }
    let tiles: [number, number, number][] = []

    try {
      tiles = cover.tiles(
        geojson as unknown as Parameters<typeof cover.tiles>[0],
        limits
      ) as [number, number, number][]
    } catch {
      zoomsDone++
      continue
    }

    if (tiles.length === 0) {
      zoomsDone++
      continue
    }

    // Build a geojson-vt index for this zoom level
    const tileIndex = geojsonVt(
      { type: 'FeatureCollection', features },
      { maxZoom: z, extent: 4096, buffer: 64 }
    )

    const insertBatch = db.transaction((tilesToInsert: [number, number, number][]) => {
      for (const tile of tilesToInsert) {
        const [x, y, z2] = tile
        const tileData = tileIndex.getTile(z2, x, y)
        if (!tileData) continue

        const pbf = vtpbf.fromGeojsonVt({ [layerName]: tileData }, { version: 2 })
        // MBTiles uses TMS y coordinates (flipped)
        const tmsY = Math.pow(2, z2) - 1 - y
        const compressed = zlib.gzipSync(Buffer.from(pbf))
        insertTile.run(z2, x, tmsY, compressed)
      }
    })

    insertBatch(tiles)

    zoomsDone++
    const percent = Math.round((zoomsDone / totalZooms) * 100)
    parentPort?.postMessage({ type: 'progress', percent })
  }

  db.close()
  parentPort?.postMessage({ type: 'done' })
}

run().catch((err) => {
  parentPort?.postMessage({ type: 'error', message: String(err) })
})
