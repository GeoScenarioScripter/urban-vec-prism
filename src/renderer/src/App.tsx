import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AppLayout } from '@renderer/components/layout/AppLayout'
import { DatasetsPage } from '@renderer/pages/DatasetsPage'
import { MapPage } from '@renderer/pages/MapPage'
import { SettingsPage } from '@renderer/pages/SettingsPage'
import { initDatasetsListeners } from '@renderer/store/datasetsStore'

export default function App() {
  useEffect(() => {
    initDatasetsListeners()
    return () => {
      window.api.datasets.offUploadProgress()
      window.api.tiles.offGenerationProgress()
    }
  }, [])

  return (
    <Routes>
      <Route path="/" element={<AppLayout />}>
        <Route index element={<Navigate to="/datasets" replace />} />
        <Route path="datasets" element={<DatasetsPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}
