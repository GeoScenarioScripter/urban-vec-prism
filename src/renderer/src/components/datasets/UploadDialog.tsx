import { useState } from 'react'
import { Upload } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@renderer/components/ui/dialog'
import { useDatasetsStore } from '@renderer/store/datasetsStore'

interface Props {
  open: boolean
  onClose: () => void
}

export function UploadDialog({ open, onClose }: Props) {
  const [isDragging, setIsDragging] = useState(false)
  const { uploadState, uploadDataset } = useDatasetsStore()
  const isUploading = uploadState !== null && uploadState.stage !== 'error'

  async function handleBrowse() {
    onClose()
    await uploadDataset()
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (!file) return
    const filePath = (file as File & { path?: string }).path
    if (!filePath) return
    onClose()
    window.api.datasets.upload(filePath).then((result) => {
      if (!('error' in result)) {
        useDatasetsStore.setState((s) => ({ datasets: [result, ...s.datasets] }))
      }
    })
  }

  const stageLabel: Record<string, string> = {
    copying: 'Copying file…',
    extracting: 'Extracting archive…',
    metadata: 'Extracting metadata…',
    pg_import: 'Importing to PostGIS…',
    done: 'Done',
    error: 'Upload failed',
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload Dataset</DialogTitle>
        </DialogHeader>

        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 transition-colors ${
            isDragging ? 'border-primary bg-primary/5' : 'border-border'
          }`}
        >
          <Upload className="h-10 w-10 text-muted-foreground" />
          <div className="text-center">
            <p className="text-sm font-medium">Drop your file here</p>
            <p className="text-xs text-muted-foreground mt-1">
              Supports .zip (Shapefile), .geojson, .gpkg
            </p>
          </div>
          <Button variant="outline" onClick={handleBrowse} disabled={isUploading}>
            Browse Files
          </Button>
        </div>

        {uploadState && (
          <p className={`text-sm text-center ${uploadState.stage === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>
            {uploadState.stage === 'error'
              ? `Error: ${uploadState.error}`
              : stageLabel[uploadState.stage] ?? uploadState.stage}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
