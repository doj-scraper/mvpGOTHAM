# Flight Tracker Monorepo - Work Log

---
Task ID: 1
Agent: Main
Task: Initialize monorepo with backend Express service and frontend MapLibre + Deck.gl integration

Work Log:
- Created backend mini-service in `/mini-services/backend/` with Express, CORS, and caching
- Set up Prisma schema with Flight model for geospatial data (lat/lng coordinates)
- Built `/v1/map/flights` endpoint with adaptive caching, bbox filtering, and aggregation
- Installed MapLibre GL JS and Deck.gl for frontend visualization
- Created FlightMap component with ScatterplotLayer and HeatmapLayer
- Set up Next.js API routes as proxy to backend service
- Integrated mock data generation for demo purposes (OpenSky API unavailable from sandbox)

Stage Summary:
- Backend service running on port 3001 with Express + NodeCache
- Frontend running on port 3000 with Next.js + MapLibre + Deck.gl
- API proxy routes: `/api/v1/map/flights`, `/api/v1/flights/[icao24]/context`
- Features: Real-time polling (10s), bbox filtering, altitude-based coloring, heatmap aggregation
- Mock data mode enabled for demonstration

Architecture:
```
Browser (Next.js + MapLibre + Deck.gl)
    ↓
Next.js API Routes (/api/v1/*)
    ↓
Backend Service (Express on port 3001)
    ↓
OpenSky API (or mock data)
```

Key Files:
- `/mini-services/backend/index.ts` - Express backend with caching
- `/src/components/map/FlightMap.tsx` - MapLibre + Deck.gl integration
- `/src/lib/api/flights.ts` - API client
- `/src/app/api/v1/map/flights/route.ts` - Next.js API proxy
- `/prisma/schema.prisma` - Database schema for flights
