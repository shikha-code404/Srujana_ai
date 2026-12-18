"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { PlannerStation } from "@/lib/api";
import {
  cellFill,
  isDark,
  layerValue,
  type CellLayer,
  type Selection,
  type Site,
} from "@/lib/planner";

type PickSite = {
  places: { lat: number; lng: number }[];
  pick: (lat: number, lng: number) => void;
};
function Virtual({ places, pick }: PickSite) {
  useMapEvents({ click: ({ latlng }) => pick(latlng.lat, latlng.lng) });
  return (
    <>
      {places.map((p, i) => (
        <Circle
          key={i}
          center={p}
          interactive={false}
          radius={5000}
          pathOptions={{ color: i ? "#1B6B46" : "#723B85", dashArray: "6 4", fillOpacity: 0.08 }}
        >
          <Tooltip permanent direction={i ? "right" : "left"}>
            {i ? "B" : "A"}
          </Tooltip>
        </Circle>
      ))}
    </>
  );
}
type Props = {
  twin?: PickSite;
  stations: PlannerStation[];
  sites: Site[];
  layer: CellLayer;
  showStations: boolean;
  showCandidates: boolean;
  selected: Selection | null;
  fitSignal?: number;
  onSelect: (selection: Selection) => void;
};

// The pilot area: Panvel to the east side of Pune.
const CORRIDOR: [[number, number], [number, number]] = [
  [18.46, 73.08],
  [19.02, 73.95],
];

// Shape tells them apart, not just colour: stations are round, candidates are diamonds.
function stationIcon(active: boolean) {
  const size = active ? 24 : 15;
  const ring = active ? "box-shadow:0 0 0 4px rgba(161,62,34,0.28);" : "";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="display:block;width:${size}px;height:${size}px;box-sizing:border-box;border-radius:50%;background:#E3EFE8;border:${active ? 4 : 2.5}px solid ${active ? "#A13E22" : "#1B6B46"};${ring}"></span>`,
  });
}

/**
 * Cells are only a few pixels wide until zoomed in, so each pin carries its cell's colour.
 * A dashed white pin means there is nothing to measure.
 */
function candidateIcon(rank: number, active: boolean, layer: CellLayer, site: Site) {
  const size = active ? 36 : 28;
  const color = cellFill(layer, site);
  const fill = color ?? "#FFFCF6";
  const ink = color && isDark(color) ? "#FFFFFF" : "#252925";
  const line = layer !== "off" && color === null ? "dashed" : "solid";
  const borderColor = active ? "#A13E22" : "#252925";
  const halo = active ? "box-shadow:0 0 0 4px rgba(161,62,34,0.28);" : "";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    // Sits above the cell centre, so it does not cover a station pin there.
    iconAnchor: [size / 2, size + 6],
    html: `<span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;position:relative;width:${size}px;height:${size}px"><span data-testid="pin-fill" data-fill="${fill}" style="position:absolute;inset:4px;transform:rotate(45deg);background:${fill};border:${active ? 3.5 : 2}px ${line} ${borderColor};${halo}"></span><span style="position:relative;font:700 12px sans-serif;font-variant-numeric:tabular-nums;color:${ink}">${rank}</span></span>`,
  });
}

/** Brings a selection made in a list into view, keeping space for mobile bottom sheets. */
function Follow({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    if (!map.getBounds().contains([lat, lng])) {
      map.panTo([lat, lng]);
    }
  }, [map, lat, lng]);
  return null;
}

function FitController({ fitSignal }: { fitSignal: number }) {
  const map = useMap();
  useEffect(() => {
    if (fitSignal > 0) {
      map.fitBounds(CORRIDOR, { padding: [24, 24] });
    }
  }, [map, fitSignal]);
  return null;
}

/** Leaflet must remeasure when the map moves between mobile and desktop panels. */
function ResizeController() {
  const map = useMap();
  useEffect(() => {
    let firstVisible = true;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const element = map.getContainer();
        if (!element.clientWidth || !element.clientHeight) return;
        map.invalidateSize({ pan: false });
        if (firstVisible) {
          map.fitBounds(CORRIDOR, { padding: [24, 24], animate: false });
          firstVisible = false;
        }
      });
    });
    observer.observe(map.getContainer());
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [map]);
  return null;
}

function handlers(select: () => void) {
  return {
    click: select,
    keydown: (event: L.LeafletKeyboardEvent) => {
      if (event.originalEvent.key === "Enter") select();
    },
  };
}

export default function PlannerMap(props: Props) {
  const {
    stations,
    sites,
    layer,
    showStations,
    showCandidates,
    selected,
    fitSignal = 0,
    onSelect,
  } = props;
  const [tileFailed, setTileFailed] = useState(false);

  const isSelected = (kind: Selection["kind"], id: number | string) =>
    selected?.kind === kind && selected.id === id;
  const target =
    selected?.kind === "station"
      ? stations.find((s) => s.id === selected.id)
      : sites.find((s) => s.h3_index === selected?.id);
  const stationIcons = useMemo(() => [stationIcon(false), stationIcon(true)], []);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        bounds={CORRIDOR}
        className="h-full w-full bg-[#EAE3D3]"
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: () => setTileFailed(true),
          }}
        />
        <Follow lat={target?.lat} lng={target?.lng} />
        <ResizeController />
        {props.twin && <Virtual {...props.twin} />}
        <FitController fitSignal={fitSignal} />
        {layer !== "off" &&
          sites
            .filter((site) => site.boundary.length > 0)
            .map((site) => {
              const fill = cellFill(layer, site);
              const active = isSelected("cell", site.h3_index);
              return (
                <Polygon
                  key={site.h3_index}
                  className={`cell-${site.label.toLowerCase().replace(/\W+/g, "-")}`}
                  positions={site.boundary.map(([lat, lng]): [number, number] => [lat, lng])}
                  pathOptions={{
                    color: active ? "#A13E22" : "#5C6158",
                    weight: active ? 4 : 1.5,
                    // A dashed, empty cell means there is nothing to measure.
                    dashArray: fill === null ? "4 4" : "",
                    fillColor: fill ?? "#FFFCF6",
                    fillOpacity: fill ? 0.85 : 0,
                  }}
                  eventHandlers={handlers(() => onSelect({ kind: "cell", id: site.h3_index }))}
                >
                  <Tooltip>
                    {site.label} · {layerValue(layer, site)}
                  </Tooltip>
                </Polygon>
              );
            })}
        {showCandidates &&
          sites.map((site, index) => {
            const active = isSelected("cell", site.h3_index);
            return (
              <Marker
                key={site.h3_index}
                position={[site.lat, site.lng]}
                title={`Candidate site: ${site.label}`}
                icon={candidateIcon(index + 1, active, layer, site)}
                zIndexOffset={active ? 1000 : 500}
                eventHandlers={handlers(() => onSelect({ kind: "cell", id: site.h3_index }))}
              >
                <Tooltip>
                  #{index + 1} {site.label} · {layerValue(layer, site)}
                </Tooltip>
              </Marker>
            );
          })}
        {showStations &&
          stations.map((station) => {
            const active = isSelected("station", station.id);
            return (
              <Marker
                key={station.id}
                position={[station.lat, station.lng]}
                title={`Station: ${station.name}`}
                icon={stationIcons[active ? 1 : 0]}
                zIndexOffset={active ? 1000 : 0}
                eventHandlers={handlers(() => onSelect({ kind: "station", id: station.id }))}
              >
                <Tooltip>{station.name}</Tooltip>
              </Marker>
            );
          })}
      </MapContainer>
      {tileFailed && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 left-12 z-[450] rounded-lg border border-[#D8D0C0] bg-[#FFFCF6]/95 px-2.5 py-1 text-xs text-[#5C6158] shadow-sm"
        >
          Map tiles unavailable; pins and ranked list remain interactive.
        </div>
      )}
    </div>
  );
}
