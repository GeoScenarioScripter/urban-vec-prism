import { create } from 'zustand'
import { toast } from 'sonner'
import type { DatasetRecord, UploadProgressEvent, TileProgressEvent } from '../../../shared/types'

interface DatasetsState {
  datasets: DatasetRecord[]
  isLoading: boolean
  uploadState: UploadProgressEvent | null
  searchQuery: string
  formatFilter: string

  fetchDatasets: () => Promise<void>
  uploadDataset: () => Promise<void>
  deleteDataset: (id: string) => Promise<void>
  setSearchQuery: (q: string) => void
  setFormatFilter: (f: string) => void
  updateTileStatus: (event: TileProgressEvent) => void
}

export const useDatasetsStore = create<DatasetsState>((set) => ({
  datasets: [],
  isLoading: false,
  uploadState: null,
  searchQuery: '',
  formatFilter: 'all',

  fetchDatasets: async () => {
    set({ isLoading: true })
    const datasets = await window.api.datasets.list()
    set({ datasets, isLoading: false })
  },

  uploadDataset: async () => {
    const { filePath } = await window.api.dialog.openFile()
    if (!filePath) return

    set({ uploadState: { id: '', stage: 'copying' } })
    const result = await window.api.datasets.upload(filePath)

    if ('error' in result) {
      set({ uploadState: null })
      toast.error('Upload failed', { description: result.error })
      return
    }

    set((state) => ({
      datasets: [result, ...state.datasets],
      uploadState: null,
    }))
  },

  deleteDataset: async (id: string) => {
    const result = await window.api.datasets.delete(id)
    if (result.success) {
      set((state) => ({ datasets: state.datasets.filter((d) => d.id !== id) }))
    }
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setFormatFilter: (formatFilter) => set({ formatFilter }),

  updateTileStatus: (event: TileProgressEvent) => {
    set((state) => ({
      datasets: state.datasets.map((d) =>
        d.id === event.datasetId ? { ...d, tileStatus: event.status } : d
      ),
    }))
    if (event.status === 'ready') {
      const ds = useDatasetsStore.getState().datasets.find((d) => d.id === event.datasetId)
      toast.success('Tiles ready', { description: ds?.name })
    } else if (event.status === 'error') {
      toast.error('Tile generation failed', { description: event.error })
    }
  },
}))

// Subscribe to push events once (called from app root)
export function initDatasetsListeners() {
  window.api.datasets.onUploadProgress((event) => {
    useDatasetsStore.setState({ uploadState: event })
  })

  window.api.tiles.onGenerationProgress((event) => {
    useDatasetsStore.getState().updateTileStatus(event)
  })
}
