import { useState } from 'react'
import { useSettings } from '@renderer/hooks/useSettings'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Switch } from '@renderer/components/ui/switch'
import { Separator } from '@renderer/components/ui/separator'
import { Skeleton } from '@renderer/components/ui/skeleton'

export function SettingsPage() {
  const { settings, isLoading, updateSettings } = useSettings()
  const [pgTestResult, setPgTestResult] = useState<{ success: boolean; error?: string } | null>(
    null
  )
  const [pgTesting, setPgTesting] = useState(false)

  if (isLoading || !settings) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    )
  }

  async function handleTestPg() {
    setPgTesting(true)
    setPgTestResult(null)
    const result = await window.api.settings.testPg()
    setPgTestResult(result)
    setPgTesting(false)
  }

  return (
    <div className="flex flex-col gap-6 overflow-y-auto p-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Configure storage location and connections.</p>
      </div>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-medium">Storage</h2>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Storage path</label>
          <div className="flex gap-2">
            <Input
              value={settings.storagePath}
              onChange={(e) => updateSettings({ storagePath: e.target.value })}
              className="font-mono text-sm"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Where datasets and MBTiles are stored on disk.
          </p>
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-medium">Map</h2>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Vector tile threshold</label>
          <Input
            type="number"
            min={1}
            max={50}
            value={settings.tileThreshold}
            onChange={(e) => updateSettings({ tileThreshold: Number(e.target.value) })}
            className="w-24"
          />
          <p className="text-xs text-muted-foreground">
            When visible datasets are below this count, show actual vector tiles instead of bbox
            outlines.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">MapTiler API key (optional)</label>
          <Input
            value={settings.mapTilerApiKey}
            onChange={(e) => updateSettings({ mapTilerApiKey: e.target.value })}
            placeholder="Leave empty to use free demotiles basemap"
          />
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium">PostgreSQL / PostGIS</h2>
          <Switch
            checked={settings.pgEnabled}
            onCheckedChange={(v) => updateSettings({ pgEnabled: v })}
          />
        </div>

        {settings.pgEnabled && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">Host</label>
                <Input
                  value={settings.pgHost}
                  onChange={(e) => updateSettings({ pgHost: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">Port</label>
                <Input
                  type="number"
                  value={settings.pgPort}
                  onChange={(e) => updateSettings({ pgPort: Number(e.target.value) })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">Database</label>
                <Input
                  value={settings.pgDatabase}
                  onChange={(e) => updateSettings({ pgDatabase: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">User</label>
                <Input
                  value={settings.pgUser}
                  onChange={(e) => updateSettings({ pgUser: e.target.value })}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Password</label>
              <Input
                type="password"
                value={settings.pgPassword}
                onChange={(e) => updateSettings({ pgPassword: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={handleTestPg} disabled={pgTesting}>
                {pgTesting ? 'Testing…' : 'Test Connection'}
              </Button>
              {pgTestResult && (
                <span
                  className={
                    pgTestResult.success ? 'text-sm text-green-600' : 'text-sm text-destructive'
                  }
                >
                  {pgTestResult.success ? 'Connected successfully' : pgTestResult.error}
                </span>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
