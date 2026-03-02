// API client for flight data
// All requests go through Next.js API routes which proxy to the backend service

export interface FlightProperties {
  icao24: string;
  callsign: string | null;
  altitude: number | null;
  geoAltitude: number | null;
  groundSpeed: number | null;
  heading: number | null;
  verticalRate: number | null;
  onGround: boolean;
  squawk: string | null;
  spi: boolean;
  category: number | null;
  lastContact: string;
  originCountry: string;
  count?: number; // For aggregated points
  type?: string; // 'aggregated' for heatmap points
}

export interface FlightFeature {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: FlightProperties;
}

export interface FlightsResponse {
  type: 'FeatureCollection';
  features: FlightFeature[];
  meta: {
    generated_at: string;
    next_poll_ms: number;
    count: number;
    aggregated: boolean;
    zoom: number | null;
    mock_mode?: boolean;
  };
}

export interface FlightContextResponse {
  flight: {
    icao24: string;
    callsign: string | null;
    position: {
      longitude: number;
      latitude: number;
      altitude: number | null;
    };
    telemetry: {
      groundSpeed: number | null;
      heading: number | null;
      verticalRate: number | null;
      onGround: boolean;
    };
    lastContact: string;
  };
  aircraft: null | unknown;
  route: null | unknown;
  weather: null | unknown;
  related: unknown[];
}

// Use Next.js API routes as proxy (no need for XTransformPort)
export async function fetchFlights(
  bbox?: [number, number, number, number],
  zoom?: number
): Promise<FlightsResponse> {
  const params = new URLSearchParams();
  
  if (bbox) {
    params.set('bbox', bbox.join(','));
  }
  
  if (zoom !== undefined) {
    params.set('zoom', zoom.toString());
  }
  
  const url = `/api/v1/map/flights${params.toString() ? `?${params.toString()}` : ''}`;
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch flights: ${response.status}`);
  }
  
  return response.json();
}

export async function fetchFlightContext(icao24: string): Promise<FlightContextResponse> {
  const response = await fetch(`/api/v1/flights/${icao24}/context`);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch flight context: ${response.status}`);
  }
  
  return response.json();
}
