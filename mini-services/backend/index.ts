import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import NodeCache from 'node-cache';
import { z } from 'zod';

// Configuration
const PORT = 3001;
const CACHE_TTL = 10; // 10 seconds cache
const MIN_POLL_INTERVAL = 5000; // 5 seconds minimum between polls
const USE_MOCK_DATA = true; // Set to false to use real OpenSky API

// Initialize cache
const cache = new NodeCache({ stdTTL: CACHE_TTL, checkperiod: 1 });

// Track last global fetch time for rate limiting
let lastGlobalFetch = 0;

// Validation schemas
const BboxSchema = z.string().regex(/^-?\d+\.?\d*,-?\d+\.?\d*,-?\d+\.?\d*,-?\d+\.?\d*$/);
const FlightsQuerySchema = z.object({
  bbox: BboxSchema.optional(),
  zoom: z.string().regex(/^\d+\.?\d*$/).optional().transform(v => v ? parseFloat(v) : undefined),
});

// Types for OpenSky API response
interface OpenSkyState {
  icao24: string;
  callsign: string | null;
  origin_country: string;
  time_position: number | null;
  last_contact: number;
  longitude: number | null;
  latitude: number | null;
  baro_altitude: number | null;
  on_ground: boolean;
  velocity: number | null;
  true_track: number | null;
  vertical_rate: number | null;
  sensors: number[] | null;
  geo_altitude: number | null;
  squawk: string | null;
  spi: boolean;
  position_source: number;
  category: number | null;
}

interface OpenSkyResponse {
  time: number;
  states: OpenSkyState[];
}

// Generate mock flight data for demo purposes
function generateMockFlights(bbox?: [number, number, number, number]): GeoJSON.Feature[] {
  const airlines = ['UAL', 'DAL', 'AAL', 'SWA', 'JBU', 'FDX', 'UPS', 'BAW', 'DLH', 'AFR'];
  const countries = ['United States', 'United Kingdom', 'Germany', 'France', 'Canada', 'Mexico', 'Brazil', 'Japan', 'China', 'Australia'];
  
  // Default to US bounds if no bbox provided
  const minLng = bbox?.[0] ?? -125;
  const minLat = bbox?.[1] ?? 25;
  const maxLng = bbox?.[2] ?? -65;
  const maxLat = bbox?.[3] ?? 50;
  
  const flights: GeoJSON.Feature[] = [];
  const numFlights = Math.floor(Math.random() * 100) + 150; // 150-250 flights
  
  for (let i = 0; i < numFlights; i++) {
    const icao24 = Math.random().toString(16).substring(2, 8).padStart(6, '0');
    const airline = airlines[Math.floor(Math.random() * airlines.length)];
    const flightNum = Math.floor(Math.random() * 9999) + 1;
    const altitude = Math.random() * 40000 + 1000; // 1k-41k feet in meters
    const onGround = Math.random() < 0.1; // 10% on ground
    
    flights.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [
          minLng + Math.random() * (maxLng - minLng),
          minLat + Math.random() * (maxLat - minLat),
        ] as [number, number],
      },
      properties: {
        icao24,
        callsign: `${airline}${flightNum}`,
        altitude: onGround ? null : altitude,
        geoAltitude: onGround ? null : altitude + Math.random() * 500,
        groundSpeed: onGround ? 0 : Math.random() * 200 + 150, // 150-350 m/s
        heading: Math.random() * 360,
        verticalRate: onGround ? 0 : (Math.random() - 0.5) * 20, // -10 to +10 m/s
        onGround,
        squawk: Math.floor(Math.random() * 7777).toString().padStart(4, '0'),
        spi: false,
        category: Math.floor(Math.random() * 4) + 1,
        lastContact: new Date().toISOString(),
        originCountry: countries[Math.floor(Math.random() * countries.length)],
      },
    });
  }
  
  return flights;
}

// Transform OpenSky data to GeoJSON
function transformOpenSkyData(states: OpenSkyState[]): GeoJSON.Feature[] {
  return states
    .filter(state => state.longitude !== null && state.latitude !== null)
    .map(state => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [state.longitude!, state.latitude!] as [number, number],
      },
      properties: {
        icao24: state.icao24,
        callsign: state.callsign?.trim() || null,
        altitude: state.baro_altitude,
        geoAltitude: state.geo_altitude,
        groundSpeed: state.velocity,
        heading: state.true_track,
        verticalRate: state.vertical_rate,
        onGround: state.on_ground,
        squawk: state.squawk,
        spi: state.spi,
        category: state.category,
        lastContact: new Date(state.last_contact * 1000).toISOString(),
        originCountry: state.origin_country,
      },
    }));
}

// Aggregate data for heatmap when zoomed out
function aggregateToHeatmap(features: GeoJSON.Feature[], gridSize = 1): GeoJSON.Feature[] {
  const grid: Map<string, { count: number; features: GeoJSON.Feature[] }> = new Map();
  
  for (const feature of features) {
    if (feature.geometry.type !== 'Point') continue;
    const [lng, lat] = feature.geometry.coordinates;
    const gridLng = Math.floor(lng / gridSize) * gridSize;
    const gridLat = Math.floor(lat / gridSize) * gridSize;
    const key = `${gridLng},${gridLat}`;
    
    if (!grid.has(key)) {
      grid.set(key, { count: 0, features: [] });
    }
    const cell = grid.get(key)!;
    cell.count++;
    cell.features.push(feature);
  }
  
  return Array.from(grid.entries()).map(([key, cell]) => {
    const [lng, lat] = key.split(',').map(Number);
    return {
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [lng + gridSize / 2, lat + gridSize / 2] as [number, number],
      },
      properties: {
        count: cell.count,
        type: 'aggregated',
      },
    };
  });
}

// Filter features by bounding box
function filterByBbox(features: GeoJSON.Feature[], bbox: [number, number, number, number]): GeoJSON.Feature[] {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return features.filter(feature => {
    if (feature.geometry.type !== 'Point') return false;
    const [lng, lat] = feature.geometry.coordinates;
    return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
  });
}

// Fetch from OpenSky API with rate limiting and caching
async function fetchFromOpenSky(bbox?: [number, number, number, number]): Promise<GeoJSON.Feature[]> {
  // Use mock data if enabled
  if (USE_MOCK_DATA) {
    console.log('[Mock] Generating mock flight data');
    const mockFlights = generateMockFlights(bbox);
    console.log(`[Mock] Generated ${mockFlights.length} aircraft`);
    return mockFlights;
  }
  
  // Check cache first
  const cacheKey = bbox ? `bbox:${bbox.join(',')}` : 'global';
  const cached = cache.get<GeoJSON.Feature[]>(cacheKey);
  if (cached) {
    console.log(`[Cache Hit] ${cacheKey}`);
    return cached;
  }

  // Rate limit check
  const now = Date.now();
  if (now - lastGlobalFetch < MIN_POLL_INTERVAL) {
    console.log('[Rate Limit] Using stale data');
    return cache.get<GeoJSON.Feature[]>('global') || [];
  }

  try {
    // Fetch from OpenSky (server-side, no CORS issues)
    let url = 'https://opensky-network.org/api/states/all';
    
    if (bbox) {
      // OpenSky expects: lamin, lomin, lamax, lomax (lat min, lon min, lat max, lon max)
      const [minLng, minLat, maxLng, maxLat] = bbox;
      url = `https://opensky-network.org/api/states/all?lamin=${minLat}&lomin=${minLng}&lamax=${maxLat}&lomax=${maxLng}`;
    }
    
    console.log(`[Fetching] ${url}`);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout
    
    const response = await fetch(url, {
      headers: { 'User-Agent': 'FlightTracker/1.0' },
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      throw new Error(`OpenSky API error: ${response.status}`);
    }
    
    const data: OpenSkyResponse = await response.json();
    const transformed = transformOpenSkyData(data.states || []);
    
    // Cache the results
    cache.set(cacheKey, transformed);
    lastGlobalFetch = Date.now();
    
    console.log(`[Success] Fetched ${transformed.length} aircraft`);
    return transformed;
  } catch (error) {
    console.error('[Error] Failed to fetch from OpenSky:', error);
    // Return cached data if available, otherwise empty array
    return cache.get<GeoJSON.Feature[]>('global') || [];
  }
}

// Create Express app
const app = express();

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), mockMode: USE_MOCK_DATA });
});

// Main flights endpoint
app.get('/v1/map/flights', async (req: Request, res: Response) => {
  try {
    // Parse and validate query parameters
    const query = FlightsQuerySchema.safeParse(req.query);
    
    if (!query.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: query.error.issues,
      });
    }
    
    const { bbox: bboxStr, zoom } = query.data;
    
    // Parse bounding box if provided
    let bbox: [number, number, number, number] | undefined;
    if (bboxStr) {
      const [minLng, minLat, maxLng, maxLat] = bboxStr.split(',').map(Number);
      bbox = [minLng, minLat, maxLng, maxLat];
    }
    
    // Fetch data
    let features = await fetchFromOpenSky(bbox);
    
    // If zoom is provided and less than 5, aggregate for heatmap
    let aggregated = false;
    if (zoom !== undefined && zoom < 5) {
      features = aggregateToHeatmap(features, 1);
      aggregated = true;
    }
    
    // Filter by bbox if not already filtered by API
    if (bbox && !aggregated) {
      features = filterByBbox(features, bbox);
    }
    
    // Build response
    const response: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features,
    };
    
    // Add metadata
    const metadata = {
      generated_at: new Date().toISOString(),
      next_poll_ms: CACHE_TTL * 1000,
      count: features.length,
      aggregated,
      zoom: zoom || null,
      mock_mode: USE_MOCK_DATA,
    };
    
    res.json({
      ...response,
      meta: metadata,
    });
  } catch (error) {
    console.error('[Error] /v1/map/flights:', error);
    res.status(502).json({
      error: 'Upstream data unavailable',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// Flight details endpoint (drill-down)
app.get('/v1/flights/:icao24/context', async (req: Request, res: Response) => {
  try {
    const { icao24 } = req.params;
    
    // For now, return basic context - in production this would join with
    // aircraft registry, route info, and weather data
    const cacheKey = `icao24:${icao24}`;
    const cached = cache.get(cacheKey);
    
    if (cached) {
      return res.json(cached);
    }
    
    // Fetch all flights and find the specific one
    const allFlights = await fetchFromOpenSky();
    const flight = allFlights.find(f => 
      f.geometry.type === 'Point' && f.properties?.icao24 === icao24
    );
    
    if (!flight) {
      return res.status(404).json({ error: 'Flight not found' });
    }
    
    // Build context bundle
    const context = {
      flight: {
        icao24: flight.properties?.icao24,
        callsign: flight.properties?.callsign,
        position: {
          longitude: (flight.geometry as GeoJSON.Point).coordinates[0],
          latitude: (flight.geometry as GeoJSON.Point).coordinates[1],
          altitude: flight.properties?.altitude,
        },
        telemetry: {
          groundSpeed: flight.properties?.groundSpeed,
          heading: flight.properties?.heading,
          verticalRate: flight.properties?.verticalRate,
          onGround: flight.properties?.onGround,
        },
        lastContact: flight.properties?.lastContact,
      },
      // Placeholder for additional context
      aircraft: null,
      route: null,
      weather: null,
      related: [],
    };
    
    cache.set(cacheKey, context, 60); // Cache for 60 seconds
    
    res.json(context);
  } catch (error) {
    console.error('[Error] /v1/flights/:icao24/context:', error);
    res.status(502).json({
      error: 'Failed to fetch flight context',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// Cache stats endpoint (for debugging)
app.get('/debug/cache', (_req: Request, res: Response) => {
  const keys = cache.keys();
  const stats = cache.getStats();
  res.json({
    keys,
    stats,
    lastGlobalFetch: new Date(lastGlobalFetch).toISOString(),
    cacheTTL: CACHE_TTL,
    mockMode: USE_MOCK_DATA,
  });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Unhandled Error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`\n🛫 Flight Tracker Backend running on port ${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`   Flights: http://localhost:${PORT}/v1/map/flights`);
  console.log(`   Cache TTL: ${CACHE_TTL}s`);
  console.log(`   Mock Mode: ${USE_MOCK_DATA ? 'ENABLED' : 'DISABLED (using OpenSky API)'}\n`);
});
