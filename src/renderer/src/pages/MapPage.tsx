import { useEffect, useRef, useState, useCallback } from 'react'
import type { Map as MaplibreMap } from 'maplibre-gl'
import { useSettings } from '@renderer/hooks/useSettings'
import { useDatasetsStore } from '@renderer/store/datasetsStore'
import { MapView } from '@renderer/components/map/MapView'
import { DatasetListPanel } from '@renderer/components/map/DatasetListPanel'
import { fitMapToBounds } from '@renderer/lib/mapLayers'
import type { DatasetRecord } from '../../../shared/types'

export function MapPage() {
  const { datasets, fetchDatasets } = useDatasetsStore()
  const { settings } = useSettings()
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set())
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const mapInstanceRef = useRef<MaplibreMap | null>(null)

  useEffect(() => {
    fetchDatasets()
  }, [fetchDatasets])

  // Sync new datasets into visible set
  useEffect(() => {
    setVisibleIds((prev) => {
      const next = new Set(prev)
      datasets.forEach((d) => next.add(d.id))
      return next
    })
  }, [datasets])

  const visibleDatasets = datasets.filter((d) => visibleIds.has(d.id))

  function toggleVisibility(id: string) {
    setVisibleIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleFlyTo(ds: DatasetRecord) {
    if (mapInstanceRef.current && ds.bbox) {
      const { west, south, east, north } = ds.bbox
      mapInstanceRef.current.fitBounds([west, south, east, north], { padding: 60, duration: 800 })
    }
    setHighlightedId(ds.id)
    setTimeout(() => setHighlightedId(null), 2000)
  }

  const handleLayerClick = useCallback((id: string) => {
    setHighlightedId(id)
    setTimeout(() => setHighlightedId(null), 2000)
  }, [])

  const handleMapReady = useCallback((map: MaplibreMap) => {
    mapInstanceRef.current = map
    if (datasets.length > 0) fitMapToBounds(map, datasets)
  }, [datasets])

  const threshold = settings?.tileThreshold ?? 10

  return (
    <div className="flex flex-1 overflow-hidden">
      <DatasetListPanel
        datasets={datasets}
        visibleIds={visibleIds}
        tileThreshold={threshold}
        highlightedId={highlightedId}
        onToggleVisibility={toggleVisibility}
        onFlyTo={handleFlyTo}
      />
      <MapView
        datasets={visibleDatasets}
        visibleIds={visibleIds}
        tileThreshold={threshold}
        highlightedId={highlightedId}
        onLayerClick={handleLayerClick}
        onMapReady={handleMapReady}
      />
    </div>
  )
}
