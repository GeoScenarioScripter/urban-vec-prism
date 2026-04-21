import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import * as shapefile from 'shapefile'
import proj4 from 'proj4'
import type { BBox, FieldInfo } from '../../shared/types'

export interface ExtractedMetadata {
  bbox: BBox | null
  featureCount: number
  fields: FieldInfo[]
  fileSize: number
}

// ── helpers ──────────────────────────────────────────────────────────────────

function collectCoords(geom: GeoJSON.Geometry): number[][] {
  switch (geom.type) {
    case 'Point': return [geom.coordinates as number[]]
    case 'MultiPoint':
    case 'LineString': return geom.coordinates as number[][]
    case 'MultiLineString':
    case 'Polygon': return (geom.coordinates as number[][][]).flat()
    case 'MultiPolygon': return (geom.coordinates as number[][][][]).flat(2)
    case 'GeometryCollection': return geom.geometries.flatMap(collectCoords)
    default: return []
  }
}

function bboxFromFeatures(features: GeoJSON.Feature[]): BBox | null {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity
  for (const f of features) {
    if (!f.geometry) continue
    for (const [x, y] of collectCoords(f.geometry)) {
      if (x < west) west = x; if (x > east) east = x
      if (y < south) south = y; if (y > north) north = y
    }
  }
  return west <= east && south <= north ? { west, south, east, north } : null
}

function reprojectBbox(bbox: BBox, fromProj: string): BBox {
  try {
    const convert = proj4(fromProj, 'EPSG:4326')
    const sw = convert.forward([bbox.west, bbox.south])
    const ne = convert.forward([bbox.east, bbox.north])
    return { west: sw[0], south: sw[1], east: ne[0], north: ne[1] }
  } catch {
    return bbox
  }
}

function fieldsFromProperties(props: Record<string, unknown>): FieldInfo[] {
  return Object.entries(props).map(([name, val]) => ({
    name,
    type: val === null ? 'string' : typeof val,
  }))
}

// ── format readers ────────────────────────────────────────────────────────────

async function extractGeoJson(filePath: string): Promise<ExtractedMetadata> {
  const fileSize = fs.statSync(filePath).size
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as GeoJSON.FeatureCollection
  const features = raw.features ?? []
  const bbox = bboxFromFeatures(features)
  const fields = features[0]?.properties ? fieldsFromProperties(features[0].properties) : []
  return { bbox, featureCount: features.length, fields, fileSize }
}

async function extractShapefile(filePath: string): Promise<ExtractedMetadata> {
  const fileSize = fs.statSync(filePath).size
  const dbfPath = filePath.replace(/\.shp$/i, '.dbf')
  const prjPath = filePath.replace(/\.shp$/i, '.prj')

  const features: GeoJSON.Feature[] = []
  const source = await shapefile.open(filePath, fs.existsSync(dbfPath) ? dbfPath : undefined)
  let result = await source.read()
  while (!result.done) {
    features.push(result.value as GeoJSON.Feature)
    result = await source.read()
  }

  let bbox = bboxFromFeatures(features)
  if (bbox && fs.existsSync(prjPath)) {
    const prj = fs.readFileSync(prjPath, 'utf-8').trim()
    // Only reproject if clearly not WGS84 (large coordinate values)
    if (Math.abs(bbox.west) > 180 || Math.abs(bbox.north) > 90) {
      bbox = reprojectBbox(bbox, prj)
    }
  }

  const fields = features[0]?.properties ? fieldsFromProperties(features[0].properties) : []
  return { bbox, featureCount: features.length, fields, fileSize }
}

async function extractGpkg(filePath: string): Promise<ExtractedMetadata> {
  const fileSize = fs.statSync(filePath).size
  const db = new Database(filePath, { readonly: true })
  try {
    // Get first feature layer
    const content = db.prepare(
      `SELECT table_name, min_x, min_y, max_x, max_y, srs_id
       FROM gpkg_contents WHERE data_type='features' LIMIT 1`
    ).get() as { table_name: string; min_x: number; min_y: number; max_x: number; max_y: number; srs_id: number } | undefined

    if (!content) return { bbox: null, featureCount: 0, fields: [], fileSize }

    const featureCount = (db.prepare(`SELECT COUNT(*) as n FROM "${content.table_name}"`).get() as { n: number }).n

    // Field names from table columns, excluding geometry columns
    const geomCols = new Set(
      (db.prepare(`SELECT column_name FROM gpkg_geometry_columns WHERE table_name=?`).all(content.table_name) as { column_name: string }[])
        .map((r) => r.column_name)
    )
    const cols = db.prepare(`PRAGMA table_info("${content.table_name}")`).all() as { name: string; type: string }[]
    const fields: FieldInfo[] = cols
      .filter((c) => !geomCols.has(c.name) && c.name !== 'fid')
      .map((c) => ({ name: c.name, type: c.type.toLowerCase() || 'string' }))

    // bbox from gpkg_contents; reproject if not WGS84 (srs_id 4326)
    let bbox: BBox = { west: content.min_x, south: content.min_y, east: content.max_x, north: content.max_y }
    if (content.srs_id !== 4326 && content.srs_id !== 0) {
      try {
        const srsRow = db.prepare(`SELECT definition FROM gpkg_spatial_ref_sys WHERE srs_id=?`).get(content.srs_id) as { definition: string } | undefined
        if (srsRow?.definition && srsRow.definition !== 'undefined') {
          bbox = reprojectBbox(bbox, srsRow.definition)
        }
      } catch { /* leave raw bbox */ }
    }

    return { bbox, featureCount, fields, fileSize }
  } finally {
    db.close()
  }
}

// ── public API ────────────────────────────────────────────────────────────────

export async function extractMetadata(filePath: string): Promise<ExtractedMetadata> {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.shp') return extractShapefile(filePath)
  if (ext === '.gpkg') return extractGpkg(filePath)
  return extractGeoJson(filePath) // .geojson / .json
}
