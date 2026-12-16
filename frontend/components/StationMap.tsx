"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { DeviceLocation } from "@/hooks/useDeviceLocation";
import type { StationSummary } from "@/lib/api";

const VIEWPORT_STORAGE_KEY = "evc_owner_map_viewport";

function pinIcon(free: number, total: number, active: boolean) {
  const hasFree = free > 0;
  const bg = active ? "#A13E22" : hasFree ? "#E3EFE8" : "#FFFCF6";
  const border = active ? "#702814" : hasFree ? "#1B6B46" : "#5C6158";
  const text = active ? "#FFFFFF" : hasFree ? "#134D32" : "#252925";
  const w = active ? 48 : 38;
  const h = active ? 26 : 22;
  const ring = active
    ? "box-shadow:0 0 0 4px rgba(161,62,34,0.28);"
    : "box-shadow:0 1px 4px rgba(37,41,37,0.22);";
  return L.divIcon({
    className: "",
    iconSize: [w, h],
    iconAnchor: [w / 2, h / 2],
    html: `<span style="display:inline-flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;border-radius:999px;background:${bg};border:${active ? 2.5 : 2}px solid ${border};color:${text};font:700 11px sans-serif;font-variant-numeric:tabular-nums;${ring}">${free}/${total}</span>`,
  });
}

function FitAndPersistViewport({
  boundsKey,
  bounds,
  persist,
}: {
  boundsKey: string;
  bounds: [number, number][];
  persist: boolean;
}) {
  const map = useMap();
  const prevKey = useRef("");

  useEffect(() => {
    if (!bounds.length || boundsKey === prevKey.current) return;
    prevKey.current = boundsKey;
    try {
      const raw = persist ? sessionStorage.getItem(VIEWPORT_STORAGE_KEY) : null;
      if (raw) {
        const saved = JSON.parse(raw) as { key: string; center: [number, number]; zoom: number };
        if (
          saved.key === boundsKey &&
          Array.isArray(saved.center) &&
          typeof saved.zoom === "number"
        ) {
          map.setView(saved.center, saved.zoom, { animate: false });
          return;
        }
      }
    } catch {
      // Ignore storage errors and fall back to fitting result bounds.
    }
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [map, boundsKey, bounds, persist]);

  useMapEvents({
    moveend: () => {
      if (!persist) return;
      try {
        const c = map.getCenter();
        sessionStorage.setItem(
          VIEWPORT_STORAGE_KEY,
          JSON.stringify({ key: boundsKey, center: [c.lat, c.lng], zoom: map.getZoom() }),
        );
      } catch {
        // Ignore storage errors in private browsing.
      }
    },
  });

  return null;
}

function Follow({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    const isNarrow = window.innerWidth < 1024;
    if (isNarrow) {
      // Keep the selected pin visible above the mobile bottom sheet.
      const size = map.getSize();
      const targetPoint = map.project([lat, lng]);
      const shiftedCenter = map.unproject(targetPoint.add([0, Math.round(size.y * 0.18)]));
      map.panTo(shiftedCenter, { animate: true });
      return;
    }
    if (!map.getBounds().contains([lat, lng])) {
      map.panTo([lat, lng], { animate: true });
    }
  }, [map, lat, lng]);
  return null;
}

function SearchOrigin({
  position,
  title,
  showLabel,
}: {
  position: [number, number];
  title: string;
  showLabel: boolean;
}) {
  const map = useMap();
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [24, 32],
        iconAnchor: [12, 42],
        html: '<span style="display:block;width:24px;height:24px;border-radius:50% 50% 50% 0;background:#b42318;border:3px solid white;transform:rotate(-45deg);box-shadow:0 1px 5px #0005"></span>',
      }),
    [],
  );
  return (
    <>
      <Marker position={position} icon={icon} title={title} zIndexOffset={2000}>
        <Tooltip direction="top" permanent={showLabel}>
          {title}
        </Tooltip>
      </Marker>
      <button
        type="button"
        className="absolute top-3 right-3 z-[450] rounded-lg border bg-card px-3 py-2 text-sm"
        onClick={() => map.panTo(position)}
      >
        Center on origin
      </button>
    </>
  );
}

export default function StationMap({
  stations,
  userLocation,
  searchOrigin,
  originLabel,
  privateOrigin,
  selectedId,
  onSelect,
}: {
  stations: StationSummary[];
  userLocation?: DeviceLocation | null;
  searchOrigin: { lat: number; lng: number; name: string };
  originLabel?: string;
  privateOrigin?: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const [tileFailed, setTileFailed] = useState(false);
  const lat = userLocation?.lat ?? searchOrigin.lat;
  const lng = userLocation?.lng ?? searchOrigin.lng;
  const boundsKey = `${lat},${lng}|${stations.map((s) => s.id).join("-")}`;
  const bounds = useMemo(
    () => [
      ...stations.map((s) => [s.lat, s.lng] as [number, number]),
      [lat, lng] as [number, number],
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boundsKey, lat, lng],
  );
  const selected = stations.find((s) => s.id === selectedId);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [32, 32], maxZoom: 14 }}
        className="h-full w-full bg-[#EAE3D3]"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ tileerror: () => setTileFailed(true) }}
        />
        <FitAndPersistViewport
          boundsKey={boundsKey}
          bounds={bounds}
          persist={!userLocation && !privateOrigin}
        />
        {userLocation && (
          <Circle
            center={[lat, lng]}
            radius={userLocation.accuracy}
            pathOptions={{ color: "#b42318", fillOpacity: 0.06, weight: 1 }}
          />
        )}
        <SearchOrigin
          position={[lat, lng]}
          showLabel={!!originLabel && !userLocation}
          title={
            userLocation
              ? `You are here · accuracy ±${Math.round(userLocation.accuracy)} m`
              : (originLabel ?? `Search origin: ${searchOrigin.name}`)
          }
        />
        <Follow lat={selected?.lat} lng={selected?.lng} />
        {stations.map((s) => {
          const active = s.id === selectedId;
          return (
            <Marker
              key={s.id}
              position={[s.lat, s.lng]}
              title={s.name}
              alt={s.name}
              icon={pinIcon(s.free_charger_count, s.charger_count, active)}
              zIndexOffset={active ? 1000 : 0}
              eventHandlers={{
                click: () => onSelect(s.id),
                keydown: (e) => {
                  if (e.originalEvent.key === "Enter") onSelect(s.id);
                },
              }}
            >
              <Tooltip direction="top">
                {s.short_name} · {s.free_charger_count}/{s.charger_count} available
                {s.distance_km != null && ` · ${s.distance_km.toFixed(1)} km from origin`}
              </Tooltip>
            </Marker>
          );
        })}
      </MapContainer>
      {tileFailed && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 left-12 z-[450] rounded-lg border border-[#D8D0C0] bg-[#FFFCF6]/95 px-2.5 py-1 text-xs font-medium text-[#5C6158] shadow-md"
        >
          Map tiles unavailable; use List view or station pins.
        </div>
      )}
    </div>
  );
}
