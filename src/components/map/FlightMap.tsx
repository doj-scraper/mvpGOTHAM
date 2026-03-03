'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl, { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import DeckGL from '@deck.gl/react';
import { ScatterplotLayer } from '@deck.gl/layers';
import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import { Layer, MapView } from '@deck.gl/core';
import { fetchFlights, FlightFeature, FlightsResponse } from '@/lib/api/flights';

interface FlightMapProps {
  className?: string;
}

// Initial view state (centered on US)
const INITIAL_VIEW_STATE = {
  longitude: -98.5,
  latitude: 39.0,
  zoom: 4,
  pitch: 0,
  bearing: 0,
};

// Feature flags
const FLAGS = {
  ENABLE_REAL_TIME_STREAM: true,
  ENABLE_HEATMAP: true,
  POLLING_INTERVAL_MS: 10000, // 10 seconds
};

export default function FlightMap({ className }: FlightMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const isLoadingRef = useRef(false);
  const [viewState, setViewState] = useState(INITIAL_VIEW_STATE);
  const [flights, setFlights] = useState<FlightFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<FlightsResponse['meta'] | null>(null);
  const [isAggregated, setIsAggregated] = useState(false);
  const [selectedFlight, setSelectedFlight] = useState<FlightFeature | null>(null);

  // Fetch flights data
  const loadFlights = useCallback(async (bbox?: [number, number, number, number], zoom?: number) => {
    // Prevent concurrent loads
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    
    try {
      setError(null);
      const response = await fetchFlights(bbox, zoom);
      setFlights(response.features);
      setMeta(response.meta);
      setIsAggregated(response.meta.aggregated);
      setLoading(false);
    } catch (err) {
      console.error('Failed to load flights:', err);
      setError(err instanceof Error ? err.message : 'Failed to load flights');
      setLoading(false);
    } finally {
      isLoadingRef.current = false;
    }
  }, []);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    // Create MapLibre map
    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          'osm-tiles': {
            type: 'raster',
            tiles: [
              'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            ],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'osm-tiles',
            type: 'raster',
            source: 'osm-tiles',
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center: [INITIAL_VIEW_STATE.longitude, INITIAL_VIEW_STATE.latitude],
      zoom: INITIAL_VIEW_STATE.zoom,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.addControl(new maplibregl.ScaleControl(), 'bottom-left');

    mapRef.current = map;

    // Handle map load event
    map.on('load', () => {
      loadFlights();
    });

    // Handle map move events
    map.on('moveend', () => {
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      
      setViewState({
        longitude: map.getCenter().lng,
        latitude: map.getCenter().lat,
        zoom,
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      });

      // Fetch flights for new viewport
      const bbox: [number, number, number, number] = [
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth(),
      ];
      loadFlights(bbox, zoom);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [loadFlights]);

  // Polling for real-time updates
  useEffect(() => {
    if (!FLAGS.ENABLE_REAL_TIME_STREAM) return;

    const interval = setInterval(() => {
      if (mapRef.current) {
        const bounds = mapRef.current.getBounds();
        const zoom = mapRef.current.getZoom();
        const bbox: [number, number, number, number] = [
          bounds.getWest(),
          bounds.getSouth(),
          bounds.getEast(),
          bounds.getNorth(),
        ];
        loadFlights(bbox, zoom);
      }
    }, FLAGS.POLLING_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [loadFlights]);

  // Handle flight click
  const handleFlightClick = useCallback((info: { object?: FlightFeature }) => {
    if (info.object) {
      setSelectedFlight(info.object);
    } else {
      setSelectedFlight(null);
    }
  }, []);

  // Create Deck.gl layers
  const layers: Layer[] = [];

  // Heatmap layer for aggregated data (when zoomed out)
  if (isAggregated && FLAGS.ENABLE_HEATMAP && flights.length > 0) {
    layers.push(
      new HeatmapLayer({
        id: 'flight-heatmap',
        data: flights,
        getPosition: (d: FlightFeature) => d.geometry.coordinates,
        getWeight: (d: FlightFeature) => d.properties.count || 1,
        aggregation: 'SUM',
        radiusPixels: 30,
        intensity: 1,
        threshold: 0.05,
        opacity: 0.6,
      })
    );
  }

  // Scatterplot layer for individual flights
  if (!isAggregated && flights.length > 0) {
    layers.push(
      new ScatterplotLayer({
        id: 'flight-scatter',
        data: flights,
        getPosition: (d: FlightFeature) => d.geometry.coordinates,
        getRadius: (d: FlightFeature) => {
          // Scale based on altitude (higher = smaller)
          const altitude = d.properties.altitude || 0;
          const baseRadius = 5000;
          const scaleFactor = Math.max(0.3, 1 - altitude / 50000);
          return baseRadius * scaleFactor;
        },
        getFillColor: (d: FlightFeature) => {
          // Color based on altitude
          const altitude = d.properties.altitude || 0;
          if (d.properties.onGround) return [255, 193, 7]; // Yellow for on ground
          if (altitude > 35000) return [239, 68, 68]; // Red for high altitude
          if (altitude > 20000) return [249, 115, 22]; // Orange for medium-high
          if (altitude > 10000) return [34, 197, 94]; // Green for medium
          return [59, 130, 246]; // Blue for low
        },
        getLineColor: [255, 255, 255],
        getLineWidth: 1,
        lineWidthMinPixels: 1,
        radiusMinPixels: 3,
        radiusMaxPixels: 15,
        opacity: 0.8,
        stroked: true,
        filled: true,
        pickable: true,
        onClick: handleFlightClick,
        updateTriggers: {
          getRadius: [flights],
          getFillColor: [flights],
        },
      })
    );
  }

  return (
    <div className={`relative w-full h-full ${className}`}>
      {/* MapLibre container */}
      <div ref={mapContainer} className="absolute inset-0" />

      {/* Deck.gl overlay */}
      <DeckGL
        viewState={viewState}
        layers={layers}
        controller={false} // Let MapLibre handle interaction
        getCursor={() => 'default'}
        views={new MapView({ repeat: true })}
      />

      {/* Loading indicator */}
      {loading && (
        <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-4 py-2 z-10">
          <div className="flex items-center gap-2">
            <div className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" />
            <span className="text-sm text-gray-700">Loading flights...</span>
          </div>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="absolute top-4 left-4 bg-red-50 border border-red-200 rounded-lg shadow-lg px-4 py-2 z-10">
          <span className="text-sm text-red-700">{error}</span>
        </div>
      )}

      {/* Flight info panel */}
      {selectedFlight && (
        <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-sm rounded-lg shadow-lg p-4 z-10 max-w-xs">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900">
              {selectedFlight.properties.callsign || 'Unknown'}
            </h3>
            <button
              onClick={() => setSelectedFlight(null)}
              className="text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          </div>
          <div className="space-y-1 text-sm text-gray-600">
            <p><span className="font-medium">ICAO24:</span> {selectedFlight.properties.icao24}</p>
            <p><span className="font-medium">Altitude:</span> {Math.round(selectedFlight.properties.altitude || 0).toLocaleString()} m</p>
            <p><span className="font-medium">Speed:</span> {Math.round((selectedFlight.properties.groundSpeed || 0) * 1.944).toLocaleString()} kts</p>
            <p><span className="font-medium">Heading:</span> {Math.round(selectedFlight.properties.heading || 0)}°</p>
            <p><span className="font-medium">On Ground:</span> {selectedFlight.properties.onGround ? 'Yes' : 'No'}</p>
            <p><span className="font-medium">Origin:</span> {selectedFlight.properties.originCountry}</p>
          </div>
        </div>
      )}

      {/* Stats panel */}
      {meta && (
        <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-4 py-3 z-10">
          <div className="text-sm text-gray-600 space-y-1">
            <p><span className="font-medium">Flights:</span> {meta.count.toLocaleString()}</p>
            <p><span className="font-medium">Mode:</span> {meta.aggregated ? 'Heatmap' : 'Individual'}</p>
            <p><span className="font-medium">Updated:</span> {new Date(meta.generated_at).toLocaleTimeString()}</p>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 right-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-4 py-3 z-10">
        <h4 className="font-medium text-gray-900 text-sm mb-2">Altitude Legend</h4>
        <div className="space-y-1 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-yellow-500" />
            <span>On Ground</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500" />
            <span>&lt; 10,000 m</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span>10,000 - 20,000 m</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-orange-500" />
            <span>20,000 - 35,000 m</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500" />
            <span>&gt; 35,000 m</span>
          </div>
        </div>
      </div>
    </div>
  );
}
