import fs from 'fs'
import path from 'path'
import pg from 'pg'
import Database from 'better-sqlite3'
import * as shapefile from 'shapefile'
import proj4 from 'proj4'
import { getSettings } from './settings.service'

function pgClientConfig() {
  const s = getSettings()
  return {
    host: s.pgHost,
    port: s.pgPort,
    database: s.pgDatabase,
    user: s.pgUser,
    password: s.pgPassword,
    connectionTimeoutMillis: 5000,
  }
}

export async function testPgConnection(): Promise<{ success: boolean; error?: string }> {
  const client = new pg.Client(pgClientConfig())
  try {
    await client.connect()
    await client.query('SELECT 1')
    return { success: true }
  } catch (e) {
    return { success: false, error: (e as Error).message }
  } finally {
    await client.end().catch(() => {})
  }
}

// ── reprojection ──────────────────────────────────────────────────────────────

function reprojectCoordArray(coords: number[][], fromProj: string): number[][] {
  const convert = proj4(fromProj, 'EPSG:4326')
  return coords.map((c) => convert.forward(c))
}

function reprojectGeometry(geom: GeoJSON.Geometry, fromProj: string): GeoJSON.Geometry {
  const rr = (c: number[][]) => reprojectCoordArray(c, fromProj)
  switch (geom.type) {
    case 'Point':
      return { ...geom, coordinates: proj4(fromProj, 'EPSG:4326').forward(geom.coordinates as number[]) }
    case 'MultiPoint': case 'LineString':
      return { ...geom, coordinates: rr(geom.coordinates as number[][]) }
    case 'Polygon': case 'MultiLineString':
      return { ...geom, coordinates: (geom.coordinates as number[][][]).map(rr) }
    case 'MultiPolygon':
      return { ...geom, coordinates: (geom.coordinates as number[][][][]).map((p) => p.map(rr)) }
    default: return geom
  }
}

function needsReproject(features: GeoJSON.Feature[], prj: string | null): boolean {
  if (!prj) return false
  for (const f of features) {
    if (!f.geometry) continue
    const g = f.geometry
    const c: number[] | undefined =
      g.type === 'Point' ? (g.coordinates as number[]) :
      g.type === 'LineString' || g.type === 'MultiPoint' ? (g.coordinates as number[][])[0] :
      g.type === 'Polygon' || g.type === 'MultiLineString' ? (g.coordinates as number[][][])[0]?.[0] :
      g.type === 'MultiPolygon' ? (g.coordinates as number[][][][])[0]?.[0]?.[0] : undefined
    if (c) return Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90
  }
  return false
}

// ── format readers ────────────────────────────────────────────────────────────

async function toGeoJsonFeatures(filePath: string): Promise<GeoJSON.Feature[]> {
  const ext = path.extname(filePath).toLowerCase()

  if (ext === '.geojson' || ext === '.json') {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as GeoJSON.FeatureCollection
    return raw.features ?? []
  }

  if (ext === '.shp') {
    const dbfPath = filePath.replace(/\.shp$/i, '.dbf')
    const prjPath = filePath.replace(/\.shp$/i, '.prj')
    const features: GeoJSON.Feature[] = []
    const source = await shapefile.open(filePath, fs.existsSync(dbfPath) ? dbfPath : undefined)
    let r = await source.read()
    while (!r.done) { features.push(r.value as GeoJSON.Feature); r = await source.read() }

    const prj = fs.existsSync(prjPath) ? fs.readFileSync(prjPath, 'utf-8').trim() : null
    if (needsReproject(features, prj)) {
      return features.map((f) => ({ ...f, geometry: f.geometry ? reprojectGeometry(f.geometry, prj!) : f.geometry }))
    }
    return features
  }

  if (ext === '.gpkg') {
    return readGpkgAsGeoJson(filePath)
  }

  return []
}

// Strip GPKG geometry blob header, return WKB buffer
function gpkgBlobToWkb(blob: Buffer): Buffer | null {
  if (blob[0] !== 0x47 || blob[1] !== 0x50) return null
  const envelopeBytes = [0, 32, 48, 48, 64][(blob[3] >> 1) & 0x07] ?? 0
  return blob.slice(8 + envelopeBytes)
}

async function readGpkgAsGeoJson(filePath: string): Promise<GeoJSON.Feature[]> {
  const wkx = await import('wkx')
  const db = new Database(filePath, { readonly: true })
  try {
    const content = db.prepare(
      `SELECT table_name, srs_id FROM gpkg_contents WHERE data_type='features' LIMIT 1`
    ).get() as { table_name: string; srs_id: number } | undefined
    if (!content) return []

    const geomColRow = db.prepare(
      `SELECT column_name FROM gpkg_geometry_columns WHERE table_name=?`
    ).get(content.table_name) as { column_name: string } | undefined
    const geomCol = geomColRow?.column_name ?? 'geom'

    const srsRow = db.prepare(`SELECT definition FROM gpkg_spatial_ref_sys WHERE srs_id=?`).get(content.srs_id) as { definition: string } | undefined
    const prjDef = srsRow?.definition && srsRow.definition !== 'undefined' ? srsRow.definition : null
    const reproject = content.srs_id !== 4326 && content.srs_id !== 0 && prjDef !== null

    const rows = db.prepare(`SELECT * FROM "${content.table_name}"`).all() as Record<string, unknown>[]

    return rows.map((row) => {
      const props = Object.fromEntries(Object.entries(row).filter(([k]) => k !== geomCol && k !== 'fid'))
      const blob = row[geomCol] as Buffer | null
      let geometry: GeoJSON.Geometry | null = null
      if (blob) {
        try {
          const wkbBuf = gpkgBlobToWkb(blob)
          if (wkbBuf) {
            const parsed = wkx.Geometry.parse(wkbBuf).toGeoJSON() as GeoJSON.Geometry
            geometry = reproject ? reprojectGeometry(parsed, prjDef!) : parsed
          }
        } catch { /* skip bad geometry */ }
      }
      return { type: 'Feature', geometry: geometry!, properties: props }
    })
  } finally {
    db.close()
  }
}

// ── PostGIS batch insert ──────────────────────────────────────────────────────

const BATCH_SIZE = 500

async function createTable(client: pg.Client, tableName: string, propKeys: string[]): Promise<void> {
  await client.query(`DROP TABLE IF EXISTS "${tableName}"`)
  const colDefs = propKeys.map((k) => `"${k}" TEXT`).join(', ')
  await client.query(`
    CREATE TABLE "${tableName}" (
      gid SERIAL PRIMARY KEY
      ${colDefs ? `, ${colDefs}` : ''},
      geom geometry(Geometry, 4326)
    )
  `)
}

async function batchInsert(
  client: pg.Client,
  tableName: string,
  features: GeoJSON.Feature[],
  propKeys: string[]
): Promise<void> {
  const colList = [...propKeys.map((k) => `"${k}"`), 'geom'].join(', ')

  for (let i = 0; i < features.length; i += BATCH_SIZE) {
    const batch = features.slice(i, i + BATCH_SIZE)
    const values: unknown[] = []
    const rowPlaceholders: string[] = []
    let p = 1

    for (const f of batch) {
      const propVals = propKeys.map((k) => String(f.properties?.[k] ?? ''))
      const geomJson = f.geometry ? JSON.stringify(f.geometry) : null
      const placeholders = [
        ...propVals.map(() => `$${p++}`),
        geomJson ? `ST_GeomFromGeoJSON($${p++})` : 'NULL',
      ]
      values.push(...propVals)
      if (geomJson) values.push(geomJson)
      rowPlaceholders.push(`(${placeholders.join(', ')})`)
    }

    await client.query(
      `INSERT INTO "${tableName}" (${colList}) VALUES ${rowPlaceholders.join(', ')}`,
      values
    )
  }
}

// ── public API ────────────────────────────────────────────────────────────────

export async function importDatasetToPg(filePath: string, id: string): Promise<string> {
  const tableName = `uvp_${id.replace(/-/g, '_')}`
  const features = await toGeoJsonFeatures(filePath)
  if (features.length === 0) return tableName

  const propKeys = Object.keys(features[0].properties ?? {})
  const client = new pg.Client(pgClientConfig())
  await client.connect()
  try {
    await createTable(client, tableName, propKeys)
    await batchInsert(client, tableName, features, propKeys)
    return tableName
  } finally {
    await client.end().catch(() => {})
  }
}

export async function dropDatasetFromPg(tableName: string): Promise<void> {
  const client = new pg.Client(pgClientConfig())
  try {
    await client.connect()
    await client.query(`DROP TABLE IF EXISTS "${tableName}"`)
  } finally {
    await client.end().catch(() => {})
  }
}
