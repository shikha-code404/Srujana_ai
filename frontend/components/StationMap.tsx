"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from "react-leaflet";
import type { StationSummary } from "@/lib/api";

export default function StationMap({ stations }: { stations: StationSummary[] }) {
  const bounds = useMemo(() => stations.map((s) => [s.lat, s.lng] as [number, number]), [stations]);
  return (
    <MapContainer
      key={stations.map((s) => s.id).join("-")}
      bounds={bounds}
      boundsOptions={{ padding: [30, 30], maxZoom: 14 }}
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {stations.map((s) => (
        <CircleMarker
          key={s.id}
          center={[s.lat, s.lng]}
          radius={11}
          pathOptions={{
            color: "#101214",
            weight: 2,
            fillColor: s.free_charger_count > 0 ? "#b8f5d0" : "#ffffff",
            fillOpacity: 1,
          }}
        >
          <Tooltip direction="top">{s.short_name}</Tooltip>
          <Popup>
            <strong>{s.name}</strong>
            <br />
            {s.free_charger_count} of {s.charger_count} free
            <br />
            <Link href={`/owner/stations/${s.id}`}>View and book</Link>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
