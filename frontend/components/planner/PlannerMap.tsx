"use client";

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polygon, Popup, TileLayer, Tooltip } from "react-leaflet";
import type { PlannerStation, SiteRecommendation } from "@/lib/api";

export default function PlannerMap({
  stations,
  sites,
}: {
  stations: PlannerStation[];
  sites: (Omit<SiteRecommendation, "boundary"> & { boundary: number[][] })[];
}) {
  return (
    <MapContainer
      center={[18.73, 73.48]}
      zoom={9}
      className="h-full w-full"
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {sites
        .filter((site) => site.boundary.length > 0)
        .map((site) => (
          <Polygon
            key={site.h3_index}
            positions={site.boundary.map(([lat, lng]): [number, number] => [lat, lng])}
            pathOptions={{ color: "#3730a3", fillOpacity: 0.35, weight: 2 }}
          >
            <Tooltip>
              {site.label} · score {site.score}
            </Tooltip>
            <Popup>
              {site.label} · {site.unmet_7d} unmet requests in 7 days
            </Popup>
          </Polygon>
        ))}
      {stations.map((station) => (
        <CircleMarker
          key={station.id}
          center={[station.lat, station.lng]}
          radius={5}
          pathOptions={{ color: "#134e4a", fillColor: "#5eead4", fillOpacity: 1, weight: 2 }}
        >
          <Tooltip>{station.name}</Tooltip>
          <Popup>
            <strong>{station.name}</strong>
            <ul>
              {station.chargers.map((charger, index) => (
                <li key={index}>
                  {charger.connector} · {charger.power_kw} kW
                </li>
              ))}
            </ul>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
