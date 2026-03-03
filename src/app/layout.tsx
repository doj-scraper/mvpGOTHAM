import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Flight Tracker - Real-time Aircraft Tracking",
  description:
    "Real-time aircraft tracking powered by OpenSky Network. View live flight positions with MapLibre GL and Deck.gl visualization.",
  keywords: [
    "flight tracker",
    "aircraft tracking",
    "OpenSky",
    "MapLibre",
    "Deck.gl",
    "real-time",
    "aviation",
  ],
  authors: [{ name: "Flight Tracker Team" }],
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>✈️</text></svg>",
  },
  openGraph: {
    title: "Flight Tracker",
    description: "Real-time aircraft tracking powered by OpenSky Network",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
