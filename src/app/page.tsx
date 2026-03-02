import FlightMap from '@/components/map/FlightMap';

export default function Home() {
  return (
    <main className="flex flex-col min-h-screen">
      {/* Header */}
      <header className="bg-background border-b px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl">✈️</span>
              <h1 className="text-xl font-bold text-gray-900">Flight Tracker</h1>
            </div>
            <span className="text-xs text-gray-500 hidden sm:inline">
              Real-time aircraft tracking powered by OpenSky
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="https://opensky-network.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gray-500 hover:text-gray-700 underline"
            >
              Data: OpenSky Network
            </a>
          </div>
        </div>
      </header>

      {/* Map Container */}
      <div className="flex-1 relative">
        <FlightMap className="h-full" />
      </div>

      {/* Footer */}
      <footer className="bg-background border-t px-4 py-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-500">
          <div className="flex items-center gap-4">
            <span>MapLibre GL + Deck.gl</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">Express + PostGIS Architecture</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Live
            </span>
            <span>•</span>
            <span>Auto-refresh: 10s</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
