"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMapEvents } from "react-leaflet";
import type { components } from "@/lib/api/schema";
import type { Point } from "./TripPlace";
import { formatTime } from "@/lib/format";

type Stop = components["schemas"]["StopOut"];
type DestinationCharger = components["schemas"]["DestinationChargerOut"];
type Props = {
  start?: Point;
  end?: Point;
  route: number[][];
  stops: Stop[];
  destinationChargers: DestinationCharger[];
  pin: string;
  pick: (point: Point) => void;
  active: number | null;
  select: (id: number) => void;
};
const pair = (p: Point): [number, number] => [p.lat, p.lng];

function pinIcon(text: string, color: string) {
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    html: `<span style="display:grid;place-items:center;height:32px;border-radius:50%;box-shadow:0 2px 6px #0005;border:3px solid white;background:${color};color:white;font-weight:700;font-size:14px">${text}</span>`,
  });
}
function Layers({
  start,
  end,
  route,
  stops,
  destinationChargers,
  pin,
  pick,
  active,
  select,
}: Props) {
  const map = useMapEvents({
    click(e) {
      if (pin) {
        const { lat, lng } = e.latlng;
        pick({ name: lat.toFixed(5) + ", " + lng.toFixed(5), lat, lng });
      }
    },
  });
  const coords = route.map(([lng, lat]): [number, number] => [lat, lng]);
  const bounds = JSON.stringify([
    ...coords,
    ...[start, end, ...stops, ...destinationChargers].filter((p): p is Point => !!p).map(pair),
  ]);
  useEffect(() => {
    const points = JSON.parse(bounds) as [number, number][];
    if (points.length) map.fitBounds(points, { padding: [38, 38], maxZoom: 13, animate: false });
  }, [bounds, map]);
  return (
    <>
      {coords.length > 1 && (
        <>
          <Polyline positions={coords} color="white" opacity={0.9} weight={9} />
          <Polyline positions={coords} color="#216b5b" weight={5} />
        </>
      )}
      {start && (
        <Marker position={pair(start)} title="Start" icon={pinIcon("A", "#1e2c26")}>
          <Tooltip>{start.name}</Tooltip>
        </Marker>
      )}
      {end && (
        <Marker position={pair(end)} title="Destination" icon={pinIcon("B", "#642962")}>
          <Tooltip>{end.name}</Tooltip>
        </Marker>
      )}
      {stops.map((stop, i) => (
        <Marker
          key={stop.station_id}
          title={stop.name}
          position={pair(stop)}
          icon={pinIcon(String(i + 1), active === stop.station_id ? "#1b6b46" : "#a13e22")}
          eventHandlers={{ click: () => select(stop.station_id) }}
        >
          <Tooltip
            key={String(active)}
            permanent={active === stop.station_id}
            direction="top"
            offset={[0, -16]}
          >
            {stop.name} · {formatTime(stop.arrival_at)}
          </Tooltip>
        </Marker>
      ))}
      {destinationChargers.map((charger, i) => (
        <Marker
          key={charger.station_id}
          title={charger.name}
          position={pair(charger)}
          icon={pinIcon(`C${i + 1}`, active === charger.station_id ? "#1b6b46" : "#216b5b")}
          zIndexOffset={active === charger.station_id ? 500 : -100}
          eventHandlers={{ click: () => select(charger.station_id) }}
        >
          <Tooltip
            key={String(active)}
            permanent={active === charger.station_id}
            direction="top"
            offset={[0, -16]}
          >
            {charger.name} · {charger.distance_km} km from destination
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}
export default function TripMap(props: Props) {
  return (
    <MapContainer
      center={[18.68, 73.58]}
      zoom={9}
      scrollWheelZoom={false}
      className={`isolate z-0 h-72 w-full sm:h-96 lg:h-[clamp(360px,52dvh,580px)] ${props.pin ? "!cursor-crosshair" : ""}`}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <Layers {...props} />
    </MapContainer>
  );
}
