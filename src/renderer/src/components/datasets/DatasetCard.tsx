import { useState } from 'react'
import { FolderOpen, FileSearch, Trash2, Zap, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { Card, CardContent, CardHeader } from '@renderer/components/ui/card'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@renderer/components/ui/dialog'
import { useDatasetsStore } from '@renderer/store/datasetsStore'
import type { DatasetRecord } from '../../../../shared/types'

const FORMAT_STYLES: Record<string, string> = {
  geojson: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  shp: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  gpkg: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function formatBbox(bbox: DatasetRecord['bbox']): string {
  if (!bbox) return 'Unknown'
  return `${bbox.west.toFixed(3)}, ${bbox.south.toFixed(3)}, ${bbox.east.toFixed(3)}, ${bbox.north.toFixed(3)}`
}

interface Props {
  dataset: DatasetRecord
}

export function DatasetCard({ dataset }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { deleteDataset } = useDatasetsStore()

  async function handleGenerateTiles() {
    await window.api.tiles.generate(dataset.id)
  }

  return (
    <>
      <Card className="flex flex-col gap-0 overflow-hidden">
        {/* Color stripe */}
        <div className="h-1 w-full" style={{ backgroundColor: dataset.color }} />

        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <h3 className="truncate text-sm font-semibold leading-tight">{dataset.name}</h3>
              </TooltipTrigger>
              <TooltipContent>{dataset.name}</TooltipContent>
            </Tooltip>
            <Badge className={`shrink-0 text-xs ${FORMAT_STYLES[dataset.format] ?? ''}`}>
              {dataset.format.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-3 pt-0">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>Size</span>
            <span className="text-foreground font-medium">{formatBytes(dataset.fileSize)}</span>
            <span>Features</span>
            <span className="text-foreground font-medium">
              {dataset.featureCount?.toLocaleString() ?? '—'}
            </span>
            <span>Fields</span>
            <span className="text-foreground font-medium">{dataset.fields.length}</span>
            <span>Bbox</span>
            <span className="text-foreground font-medium truncate" title={formatBbox(dataset.bbox)}>
              {formatBbox(dataset.bbox)}
            </span>
          </div>

          {/* Tile status */}
          <div className="flex items-center gap-1.5">
            {dataset.tileStatus === 'pending' && (
              <span className="text-xs text-muted-foreground">Tiles not generated</span>
            )}
            {dataset.tileStatus === 'generating' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                <span className="text-xs text-primary">Generating tiles…</span>
              </>
            )}
            {dataset.tileStatus === 'ready' && (
              <>
                <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                <span className="text-xs text-green-600">Tiles ready</span>
              </>
            )}
            {dataset.tileStatus === 'error' && (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                <span className="text-xs text-destructive">Tile generation failed</span>
              </>
            )}
          </div>

          {/* Created date */}
          <p className="text-xs text-muted-foreground">
            Added {formatDistanceToNow(new Date(dataset.createdAt), { addSuffix: true })}
          </p>

          {/* Actions */}
          <div className="flex items-center gap-1 border-t border-border pt-2 mt-auto">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs flex-1"
              disabled={
                dataset.tileStatus === 'generating' || dataset.tileStatus === 'ready'
              }
              onClick={handleGenerateTiles}
            >
              <Zap className="h-3 w-3 mr-1" />
              {dataset.tileStatus === 'ready' ? 'Tiles ready' : 'Generate Tiles'}
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Open containing folder"
                  onClick={() => window.api.datasets.openFolder(dataset.id)}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open folder</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Show file in explorer"
                  onClick={() => window.api.datasets.showFile(dataset.id)}
                >
                  <FileSearch className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Show file</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  aria-label="Delete dataset"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{dataset.name}&rdquo;?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete the dataset file and its MBTiles. This action cannot be
            undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                setConfirmDelete(false)
                await deleteDataset(dataset.id)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
