import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Badge } from '@renderer/components/ui/badge'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { DatasetCard } from '@renderer/components/datasets/DatasetCard'
import { UploadDialog } from '@renderer/components/datasets/UploadDialog'
import { useDatasetsStore } from '@renderer/store/datasetsStore'
import type { DatasetRecord } from '../../../shared/types'

const FORMAT_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'geojson', label: 'GeoJSON' },
  { value: 'shp', label: 'SHP' },
  { value: 'gpkg', label: 'GPKG' },
]

export function DatasetsPage() {
  const { datasets, isLoading, searchQuery, formatFilter, fetchDatasets, setSearchQuery, setFormatFilter } =
    useDatasetsStore()
  const [uploadOpen, setUploadOpen] = useState(false)
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetchDatasets()
  }, [fetchDatasets])

  function handleSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(() => setSearchQuery(val), 300)
  }

  const filtered: DatasetRecord[] = datasets.filter((d) => {
    const matchesSearch =
      !searchQuery ||
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.fields.some((f) => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
    const matchesFormat = formatFilter === 'all' || d.format === formatFilter
    return matchesSearch && matchesFormat
  })

  return (
    <TooltipProvider>
      <div className="flex flex-1 flex-col gap-4 overflow-hidden p-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold shrink-0">Datasets</h1>
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <Input
              placeholder="Search by name or field…"
              onChange={handleSearch}
              className="h-8"
            />
          </div>
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Upload
          </Button>
        </div>

        {/* Format filters */}
        <div className="flex gap-2">
          {FORMAT_FILTERS.map((f) => (
            <Badge
              key={f.value}
              variant={formatFilter === f.value ? 'default' : 'outline'}
              className="cursor-pointer select-none"
              onClick={() => setFormatFilter(f.value)}
            >
              {f.label}
            </Badge>
          ))}
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-56 w-full rounded-lg" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
              <p className="text-lg font-medium">
                {datasets.length === 0 ? 'No datasets yet' : 'No results'}
              </p>
              <p className="text-sm">
                {datasets.length === 0
                  ? 'Upload your first vector dataset to get started.'
                  : 'Try adjusting your search or filter.'}
              </p>
              {datasets.length === 0 && (
                <Button variant="outline" onClick={() => setUploadOpen(true)}>
                  Upload Dataset
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 pb-4">
              {filtered.map((d) => (
                <DatasetCard key={d.id} dataset={d} />
              ))}
            </div>
          )}
        </div>
      </div>

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </TooltipProvider>
  )
}
