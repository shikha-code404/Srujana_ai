"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window`, so it must never render on the server.
const Map = dynamic(() => import("./Map"), {
  ssr: false,
  loading: () => <p className="p-4 text-sm text-gray-500">Loading map…</p>,
});

export default function MapView() {
  return <Map />;
}
