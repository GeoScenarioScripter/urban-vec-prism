# urban-vec-prism

A desktop geospatial vector dataset manager built with Electron, React, and TypeScript.

![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)
![Electron](https://img.shields.io/badge/Electron-39-47848F)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Upload vector datasets** — drag-and-drop or browse for `.geojson`, `.gpkg`, and `.zip` (Shapefile) files
- **Automatic metadata extraction** — bounding box, feature count, field schema, file size
- **Local vector tile generation** — converts datasets to MBTiles format served by a built-in tile server
- **Card view** — searchable, filterable dataset library with per-card actions
- **Interactive map** — MapLibre GL JS map that auto-switches between bbox outlines and real vector tile layers based on a configurable threshold
- **Basemap selector** — switch between Carto Voyager, Positron, Dark Matter, OpenFreeMap Liberty/Bright, and MapLibre demo tiles
- **Optional PostGIS integration** — upload datasets directly into a PostgreSQL/PostGIS database

## Tech Stack

| Layer | Technology |
|---|---|
| Shell | Electron 39 + electron-vite |
| UI | React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui |
| State | Zustand |
| Routing | React Router v7 |
| Map | MapLibre GL JS |
| Local DB | better-sqlite3 (datasets + MBTiles) |
| Settings | electron-store |
| Geo I/O | shapefile, wkx, proj4 (pure JS — no native geo deps) |
| Tile server | Fastify |
| PostgreSQL | node-postgres (pg) |

## Getting Started

### Prerequisites

- Node.js 18+
- Windows: [Visual Studio Build Tools 2022](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) (required to compile `better-sqlite3`)

### Install

```bash
npm install
```

`better-sqlite3` is the only native module and is automatically rebuilt for Electron during `postinstall`.

### Development

```bash
npm run dev
```

### Build

```bash
# Windows
npm run build:win

# macOS
npm run build:mac

# Linux
npm run build:linux
```

Distributables are output to `dist/`.

## Configuration

Open **Settings** in the sidebar to configure:

| Setting | Description |
|---|---|
| Storage path | Where datasets and MBTiles files are stored (default: app userData) |
| Tile threshold | Max visible datasets before switching from vector tiles to bbox outlines |
| MapTiler API key | Optional — for MapTiler basemaps |
| PostgreSQL | Host, port, database, credentials for optional PostGIS integration |

## PostGIS Integration

When enabled, uploading a dataset also imports it into a PostGIS table named `uvp_<id>`. Supports GeoJSON, Shapefile, and GeoPackage. Coordinates are automatically reprojected to WGS84 (EPSG:4326). The table is dropped when the dataset is deleted.

## Project Structure

```
src/
  main/
    ipc/          IPC handlers (datasets, settings, tiles, dialog)
    services/     upload, metadata, tileGen, tileServer, postgres
    workers/      tileGenWorker.ts (Worker thread for MBTiles encoding)
    db/           better-sqlite3 schema + connection
  preload/        Typed contextBridge (window.api)
  shared/         Types shared between main and renderer
  renderer/src/
    pages/        DatasetsPage, MapPage, SettingsPage
    components/   DatasetCard, UploadDialog, MapView, DatasetListPanel, shadcn/ui
    store/        datasetsStore (Zustand)
    lib/          mapLayers, colorUtils
```

## License

MIT
