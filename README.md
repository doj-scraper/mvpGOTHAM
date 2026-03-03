# GOTHAM MVP — Aviation Security Situational Awareness

GOTHAM is an MVP security operations interface for real-time aviation monitoring. It visualizes live aircraft telemetry on an interactive map, supports viewport-aware querying, and is structured for production hardening and Vercel deployment.

## What this MVP does

- Displays near real-time flight positions on a MapLibre base map.
- Uses Deck.gl layers for:
  - **point rendering** at higher zoom levels,
  - **heatmap aggregation** at lower zoom levels.
- Polls flight data on an interval and when the map viewport changes.
- Includes a Prisma schema for persisted flight and cache records.

## Tech stack

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Geospatial UI:** MapLibre GL + Deck.gl
- **Data + ORM:** Prisma (`sqlite` for local MVP)
- **Runtime tooling:** Bun-compatible scripts
- **Deployment target:** Vercel

## Project layout

```text
src/
  app/
    page.tsx                 # Main map-centric UI
    layout.tsx               # Metadata + root shell
    api/route.ts             # Health/sample endpoint
  components/map/FlightMap.tsx
  lib/api/flights.ts         # Browser-side API client
prisma/schema.prisma         # Data model (MVP)
docs/ARCHITECTURE.md         # System architecture
AGENTS.md                    # Contributor/agent execution guide
```

## Local development

### 1) Install

```bash
bun install
```

### 2) Run dev server

```bash
bun run dev
```

Open `http://localhost:3000`.

### 3) Validate quality

```bash
bun run lint
bun run build
```

## Environment variables

Create `.env.local`:

```bash
DATABASE_URL="file:./db/custom.db"
NEXT_PUBLIC_API_BASE_URL=""
```

Notes:
- `DATABASE_URL` is required by Prisma.
- `NEXT_PUBLIC_API_BASE_URL` is optional in this MVP because requests currently go to same-origin Next.js API routes.

## Vercel deployment

This repo is prepped for Vercel with `vercel.json` and standard Next.js build scripts.

### Recommended Vercel settings

- Framework preset: **Next.js**
- Install command: `bun install --frozen-lockfile`
- Build command: `bun run build`
- Output directory: **(leave default for Next.js)**

### Deploy

- Connect the repository in Vercel UI, or
- Use CLI:

```bash
vercel
```

## Production hardening backlog (recommended)

1. Add authenticated API routes and RBAC for analyst/admin roles.
2. Move from SQLite to Postgres + PostGIS.
3. Add ingestion service isolation and queue-based buffering.
4. Add API rate limiting and request signing for upstream feeds.
5. Add error monitoring (Sentry) + OpenTelemetry traces.
6. Add end-to-end smoke tests on each preview deployment.

## Notes on generated origins

Some scaffolded files may still reference Z.ai-generated origins in commit history or comments. This documentation reflects the custom GOTHAM MVP project intent and deployment workflow.
