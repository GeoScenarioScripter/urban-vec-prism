import { NavLink, Outlet } from 'react-router-dom'
import { Layers, Map, Settings } from 'lucide-react'
import { cn } from '@renderer/lib/utils'
import { Toaster } from '@renderer/components/ui/sonner'
import { ErrorBoundary } from './ErrorBoundary'

const navItems = [
  { to: '/datasets', icon: Layers, label: 'Datasets' },
  { to: '/map', icon: Map, label: 'Map' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export function AppLayout() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <aside className="flex w-14 flex-col items-center border-r border-border bg-sidebar py-4 gap-1">
        <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
          <Layers className="h-4 w-4 text-primary-foreground" />
        </div>
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            className={({ isActive }) =>
              cn(
                'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                isActive
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              )
            }
          >
            <Icon className="h-5 w-5" />
          </NavLink>
        ))}
      </aside>
      <main className="flex flex-1 flex-col overflow-hidden">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Toaster richColors position="bottom-right" />
    </div>
  )
}
