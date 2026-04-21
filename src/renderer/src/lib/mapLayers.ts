import type { Map as MapLibreMap } from 'maplibre-gl'
import type { DatasetRecord } from '../../../shared/types'

const LAYER_PREFIX = 'uvp-'

export function removeAllDatasetLayers(map: MapLibreMap): void {
  const style = map.getStyle()
  if (!style?.layers) return
  const toRemove = style.layers
    .filter((l) => l.id.startsWith(LAYER_PREFIX))
    .map((l) => l.id)
  toRemove.forEach((id) => {
    if (map.getLayer(id)) map.removeLayer(id)
  })
  const sources = Object.keys(style.sources ?? {}).filter((s) => s.startsWith(LAYER_PREFIX))
  sources.forEach((id) => {
    if (map.getSource(id)) map.removeSource(id)
  })
}

export function addBboxLayer(map: MapLibreMap, dataset: DatasetRecord): void {
  if (!dataset.bbox) return
  const { west, south, east, north } = dataset.bbox
  const sourceId = `${LAYER_PREFIX}bbox-${dataset.id}`
  const layerLineId = `${LAYER_PREFIX}line-${dataset.id}`
  const layerLabelId = `${LAYER_PREFIX}label-${dataset.id}`

  if (map.getSource(sourceId)) return

  map.addSource(sourceId, {
    type: 'geojson',
    data: {
      type: 'Feature',
      properties: { name: dataset.name },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [west, south], [east, south], [east, north], [west, north], [west, south],
        ]],
      },
    },
  })

  map.addLayer({
    id: layerLineId,
    type: 'line',
    source: sourceId,
    paint: {
      'line-color': dataset.color,
      'line-width': 2,
      'line-opacity': 0.8,
    },
  })

  map.addLayer({
    id: layerLabelId,
    type: 'symbol',
    source: sourceId,
    layout: {
      'text-field': dataset.name,
      'text-size': 12,
      'text-anchor': 'center',
    },
    paint: {
      'text-color': dataset.color,
      'text-halo-color': '#fff',
      'text-halo-width': 1,
    },
  })
}

export function addVectorTileLayer(
  map: MapLibreMap,
  dataset: DatasetRecord,
  port: number
): void {
  const sourceId = `${LAYER_PREFIX}vt-${dataset.id}`
  const layerId = `${LAYER_PREFIX}vtlayer-${dataset.id}`

  if (map.getSource(sourceId)) return

  map.addSource(sourceId, {
    type: 'vector',
    tiles: [`http://127.0.0.1:${port}/tiles/${dataset.id}/{z}/{x}/{y}.pbf`],
    minzoom: 0,
    maxzoom: 14,
  })

  map.addLayer({
    id: layerId,
    type: 'fill',
    source: sourceId,
    'source-layer': dataset.name,
    paint: {
      'fill-color': dataset.color,
      'fill-opacity': 0.4,
      'fill-outline-color': dataset.color,
    },
  })
}

export function fitMapToBounds(map: MapLibreMap, datasets: DatasetRecord[]): void {
  const withBbox = datasets.filter((d) => d.bbox)
  if (withBbox.length === 0) return

  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity
  for (const d of withBbox) {
    const b = d.bbox!
    west = Math.min(west, b.west)
    south = Math.min(south, b.south)
    east = Math.max(east, b.east)
    north = Math.max(north, b.north)
  }

  if (west < east && south < north) {
    map.fitBounds([west, south, east, north], { padding: 40, duration: 800 })
  }
}
