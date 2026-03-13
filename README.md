# Knowledge Graph — Interactive Progress Tracker

Force-directed knowledge graph built with Next.js 16, React 19, D3.js v7, Tailwind CSS v4, and shadcn/Radix UI.

## Setup

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Stack

- **Next.js 16** (App Router, TypeScript)
- **React 19**
- **D3.js v7** — force simulation, zoom, drag
- **Tailwind CSS v4** — CSS-first config via `@import "tailwindcss"`
- **@radix-ui/react-slider** — accessible slider for progress input
- **localStorage** — automatic persistence

## Features

| Feature | Detail |
|---------|--------|
| Force graph | D3 simulation with collision, charge, link forces |
| Node names | Shown below every node, prefix stripped |
| Progress arcs | Circular arc sweeping clockwise by score |
| Color coding | None → red → orange → green by progress % |
| Light/dark theme | Toggle in header, persists to localStorage |
| Select highlight | Selected node + all ancestors + all descendants highlighted |
| Hover highlight | Hover lights up full subtree path |
| Drill-down | Double-click a node to zoom into its subtree |
| Breadcrumb | Header shows full drill path; click any crumb to navigate back |
| Note field | Free-text notes per node, saved on blur |
| Shadcn Slider | Click-and-drag slider for setting current score |
| Context menu | Native-like: closes on outside click, scroll, resize, ESC |
| Export / Import | Full JSON roundtrip |

## Interactions

| Action | Effect |
|--------|--------|
| Left click | Select node, open sidebar |
| Double click | Drill into node (becomes new graph root) |
| Right click | Context menu |
| Drag node | Reposition |
| Scroll | Zoom |
| Drag canvas | Pan |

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
