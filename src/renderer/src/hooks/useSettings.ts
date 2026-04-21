import { useState, useEffect, useCallback } from 'react'
import type { AppSettings } from '../../../shared/types'

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    window.api.settings.get().then((s) => {
      setSettings(s)
      setIsLoading(false)
    })
  }, [])

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const updated = await window.api.settings.update(partial)
    setSettings(updated)
    return updated
  }, [])

  return { settings, isLoading, updateSettings }
}
