import { useEffect, useRef, useState } from 'react'
import maplibregl, { type Map as MaplibreMap } from 'maplibre-gl'
import {
  removeAllDatasetLayers,
  addBboxLayer,
  addVectorTileLayer,
  fitMapToBounds,
} from '@renderer/lib/mapLayers'
import type { DatasetRecord } from '../../../../shared/types'

interface BasemapStyle {
  id: string
  label: string
  url: string
}

const BASEMAP_STYLES: BasemapStyle[] = [
  { id: 'voyager',     label: 'Voyager',     url: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json' },
  { id: 'positron',   label: 'Positron',    url: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json' },
  { id: 'dark-matter',label: 'Dark Matter', url: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json' },
  { id: 'liberty',    label: 'Liberty',     url: 'https://tiles.openfreemap.org/styles/liberty' },
  { id: 'bright',     label: 'Bright',      url: 'https://tiles.openfreemap.org/styles/bright' },
  { id: 'demotiles',  label: 'Demo',        url: 'https://demotiles.maplibre.org/style.json' },
]

const DEFAULT_STYLE = BASEMAP_STYLES[0]

interface Props {
  datasets: DatasetRecord[]
  visibleIds: Set<string>
  tileThreshold: number
  highlightedId: string | null
  onLayerClick: (id: string) => void
  onMapReady?: (map: MaplibreMap) => void
}

export function MapView({ datasets, visibleIds, tileThreshold, onLayerClick, onMapReady }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MaplibreMap | null>(null)
  const [mapLoaded, setMapLoaded] = useState(false)
  const [tilePort, setTilePort] = useState<number | null>(null)
  const [activeStyle, setActiveStyle] = useState<BasemapStyle>(DEFAULT_STYLE)
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DEFAULT_STYLE.url,
      center: [0, 20],
      zoom: 1.5,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    map.on('load', () => {
      setMapLoaded(true)
      onMapReady?.(map)
    })
    mapRef.current = map

    window.api.tiles.getServerPort().then((p) => setTilePort(p))

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Switch basemap style while preserving dataset layers
  function handleStyleChange(style: BasemapStyle) {
    const map = mapRef.current
    if (!map) return
    setPickerOpen(false)
    if (style.id === activeStyle.id) return
    setActiveStyle(style)
    setMapLoaded(false)
    map.setStyle(style.url)
    map.once('styledata', () => setMapLoaded(true))
  }

  // Re-draw layers whenever datasets, visibility, threshold, or style changes
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoaded) return

    removeAllDatasetLayers(map)

    const visible = datasets.filter((d) => visibleIds.has(d.id))
    const aboveThreshold = visible.length > tileThreshold

    for (const ds of visible) {
      if (aboveThreshold || ds.tileStatus !== 'ready' || tilePort === null) {
        addBboxLayer(map, ds)
      } else {
        addVectorTileLayer(map, ds, tilePort)
      }
    }

    const layerIds = map
      .getStyle()
      .layers?.filter((l) => l.id.startsWith('uvp-'))
      .map((l) => l.id) ?? []

    layerIds.forEach((id) => {
      map.on('click', id, () => {
        const match = id.match(/uvp-(?:line|vtlayer)-(.+)/)
        if (match) onLayerClick(match[1])
      })
      map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', id, () => { map.getCanvas().style.cursor = '' })
    })
  }, [datasets, visibleIds, tileThreshold, tilePort, mapLoaded, onLayerClick])

  return (
    <div className="relative flex-1">
      <div ref={containerRef} className="absolute inset-0 h-full" role="application" aria-label="Dataset map" />

      {!mapLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/60">
          <div className="text-sm text-muted-foreground">Loading map…</div>
        </div>
      )}

      {/* Basemap picker — bottom right, above MapLibre attribution */}
      <div className="absolute bottom-8 right-2 z-10">
        {pickerOpen && (
          <div className="mb-1 flex flex-col gap-0.5 rounded-lg border border-border bg-background/95 p-1 shadow-lg backdrop-blur-sm">
            {BASEMAP_STYLES.map((s) => (
              <button
                key={s.id}
                onClick={() => handleStyleChange(s)}
                className={`rounded px-3 py-1.5 text-left text-xs transition-colors hover:bg-accent ${
                  s.id === activeStyle.id ? 'bg-accent font-medium text-accent-foreground' : 'text-foreground'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        <button
          onClick={() => setPickerOpen((v) => !v)}
          className="rounded-lg border border-border bg-background/95 px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur-sm transition-colors hover:bg-accent"
          aria-label="Change basemap style"
        >
          {activeStyle.label}
        </button>
      </div>
    </div>
  )
}

export function fitMap(datasets: DatasetRecord[]) {
  return (map: MaplibreMap) => fitMapToBounds(map, datasets)
}
