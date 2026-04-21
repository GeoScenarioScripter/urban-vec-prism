import { useState } from 'react'
import { ChevronRight, ChevronDown, Crosshair } from 'lucide-react'
import { Input } from '@renderer/components/ui/input'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@renderer/components/ui/collapsible'
import { Separator } from '@renderer/components/ui/separator'
import type { DatasetRecord } from '../../../../shared/types'

const FORMAT_STYLES: Record<string, string> = {
  geojson: 'bg-blue-100 text-blue-700',
  shp: 'bg-orange-100 text-orange-700',
  gpkg: 'bg-green-100 text-green-700',
}

function formatBbox(ds: DatasetRecord): string {
  if (!ds.bbox) return 'Unknown'
  const b = ds.bbox
  return `${b.west.toFixed(2)}, ${b.south.toFixed(2)}, ${b.east.toFixed(2)}, ${b.north.toFixed(2)}`
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface Props {
  datasets: DatasetRecord[]
  visibleIds: Set<string>
  tileThreshold: number
  highlightedId: string | null
  onToggleVisibility: (id: string) => void
  onFlyTo: (ds: DatasetRecord) => void
}

export function DatasetListPanel({
  datasets,
  visibleIds,
  tileThreshold,
  highlightedId,
  onToggleVisibility,
  onFlyTo,
}: Props) {
  const [search, setSearch] = useState('')
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())

  const filtered = datasets.filter(
    (d) => !search || d.name.toLowerCase().includes(search.toLowerCase())
  )

  const visibleCount = [...visibleIds].filter((id) => filtered.some((d) => d.id === id)).length
  const showingTiles = visibleCount <= tileThreshold

  function toggleOpen(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="flex w-72 shrink-0 flex-col border-r border-border bg-background">
      <div className="p-3 border-b border-border">
        <Input
          placeholder="Search datasets…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-7 text-xs"
        />
      </div>

      <ScrollArea className="flex-1">
        <div className="p-1">
          {filtered.map((ds) => {
            const isVisible = visibleIds.has(ds.id)
            const isOpen = openIds.has(ds.id)
            const isHighlighted = highlightedId === ds.id

            return (
              <Collapsible key={ds.id} open={isOpen} onOpenChange={() => toggleOpen(ds.id)}>
                <div
                  className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors ${
                    isHighlighted ? 'bg-accent' : 'hover:bg-accent/50'
                  }`}
                >
                  {/* Visibility toggle (color dot) */}
                  <button
                    className="shrink-0 h-3 w-3 rounded-full border-2 transition-opacity"
                    style={{
                      backgroundColor: isVisible ? ds.color : 'transparent',
                      borderColor: ds.color,
                    }}
                    onClick={() => onToggleVisibility(ds.id)}
                    aria-label={isVisible ? 'Hide dataset' : 'Show dataset'}
                  />

                  <CollapsibleTrigger asChild>
                    <button className="flex flex-1 items-center gap-1 text-left min-w-0">
                      {isOpen ? (
                        <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate font-medium">{ds.name}</span>
                    </button>
                  </CollapsibleTrigger>

                  <Badge className={`text-[10px] px-1 py-0 h-4 ${FORMAT_STYLES[ds.format] ?? ''}`}>
                    {ds.format}
                  </Badge>

                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-5 w-5 shrink-0"
                    aria-label="Fly to dataset"
                    onClick={() => onFlyTo(ds)}
                  >
                    <Crosshair className="h-3 w-3" />
                  </Button>
                </div>

                <CollapsibleContent>
                  <div className="ml-6 mr-2 mb-1 rounded bg-muted/50 p-2 text-xs text-muted-foreground space-y-1">
                    <div className="flex justify-between">
                      <span>Features</span>
                      <span className="text-foreground">{ds.featureCount?.toLocaleString() ?? '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Size</span>
                      <span className="text-foreground">{formatBytes(ds.fileSize)}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span>Bbox</span>
                      <span className="text-foreground font-mono text-[10px] break-all">{formatBbox(ds)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tiles</span>
                      <span className={
                        ds.tileStatus === 'ready' ? 'text-green-600' :
                        ds.tileStatus === 'error' ? 'text-destructive' :
                        ds.tileStatus === 'generating' ? 'text-primary' : 'text-muted-foreground'
                      }>{ds.tileStatus}</span>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )
          })}

          {filtered.length === 0 && (
            <p className="p-3 text-xs text-center text-muted-foreground">No datasets</p>
          )}
        </div>
      </ScrollArea>

      <Separator />
      <div className="px-3 py-2 text-[10px] text-muted-foreground">
        {showingTiles
          ? `Showing vector tiles (${visibleCount}/${tileThreshold})`
          : `Showing bbox outlines (${visibleCount} datasets, threshold: ${tileThreshold})`}
      </div>
    </div>
  )
}
