# Knowledge Graph — Interactive Progress Tracker

Force-directed knowledge graph built with Next.js 16, React 19, D3.js v7, Tailwind CSS v4, and shadcn/Radix UI.

## Setup

```bash
pnpm install
cp .env.example .env.local

# set DATABASE_URL in .env.local
pnpm db:push
pnpm dev
```

If you use Aiven and see `SELF_SIGNED_CERT_IN_CHAIN`, add this in `.env` or `.env.local`:

```bash
DRIZZLE_SSL_REJECT_UNAUTHORIZED=false
```

This disables certificate chain verification for Drizzle connections (dev shortcut).

Open [http://localhost:3000](http://localhost:3000).

## Stack

- **Next.js 16** (App Router, TypeScript)
- **React 19**
- **D3.js v7** — force simulation, zoom, drag
- **Tailwind CSS v4** — CSS-first config via `@import "tailwindcss"`
- **@radix-ui/react-slider** — accessible slider for progress input
- **localStorage** — automatic persistence
- **Drizzle ORM + PostgreSQL** — optional cloud sync by code

## Features

| Feature          | Detail                                                         |
| ---------------- | -------------------------------------------------------------- |
| Force graph      | D3 simulation with collision, charge, link forces              |
| Node names       | Shown below every node, prefix stripped                        |
| Progress arcs    | Circular arc sweeping clockwise by score                       |
| Color coding     | None → red → orange → green by progress %                      |
| Light/dark theme | Toggle in header, persists to localStorage                     |
| Select highlight | Selected node + all ancestors + all descendants highlighted    |
| Hover highlight  | Hover lights up full subtree path                              |
| Drill-down       | Double-click a node to zoom into its subtree                   |
| Breadcrumb       | Header shows full drill path; click any crumb to navigate back |
| Note field       | Free-text notes per node, saved on blur                        |
| Shadcn Slider    | Click-and-drag slider for setting current score                |
| Context menu     | Native-like: closes on outside click, scroll, resize, ESC      |
| Export / Import  | Full JSON roundtrip                                            |
| Cloud sync       | Optional no-auth sync via shared code                          |

## Cloud Sync (No Auth)

- Click `Enable Sync` to create a sync code and upload current graph.
- Use `Link Code` on another device to pull the same graph.
- Changes are saved locally and pushed to cloud automatically (debounced).
- `Sync Now` forces an immediate upload.

Anyone with the sync code can read/write that graph. Treat it like a secret.

## Interactions

| Action       | Effect                                   |
| ------------ | ---------------------------------------- |
| Left click   | Select node, open sidebar                |
| Double click | Drill into node (becomes new graph root) |
| Right click  | Context menu                             |
| Drag node    | Reposition                               |
| Scroll       | Zoom                                     |
| Drag canvas  | Pan                                      |

## Data Format

```json
{
  "graphName": "My Graph",
  "root": {
    "id": "root",
    "name": "Root",
    "current": 0,
    "total": 5,
    "collapsed": false,
    "note": "Optional notes",
    "children": [...]
  }
}
```

## CSV Translation Workflow

For Google Sheets, use the split workflow instead of one huge CSV:

1. Export one CSV per category:

```bash
pnpm fe:csv:export-split
```

2. Open the files inside `src/data/fe_siken_full.translations/` in Google Sheets and translate only the `translated_text` column.

3. Keep `manifest.json` unchanged, download the edited CSVs, then rebuild the translated JSON:

```bash
pnpm fe:csv:import-split
```

The importer checks both the JSON pointer and the original source text before writing anything back, so stale rows or moved rows fail fast instead of corrupting the JSON.

If you still want the single-file export, the legacy commands remain available as `pnpm fe:csv:export` and `pnpm fe:csv:import`.
