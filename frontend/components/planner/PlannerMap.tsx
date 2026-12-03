"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { PlannerStation } from "@/lib/api";
import {
  cellFill,
  isDark,
  layerValue,
  type CellLayer,
  type Selection,
  type Site,
} from "@/lib/planner";

type Props = {
  stations: PlannerStation[];
  sites: Site[];
  layer: CellLayer;
  showStations: boolean;
  showCandidates: boolean;
  selected: Selection | null;
  onSelect: (selection: Selection) => void;
};

// The pilot area: Panvel to the east side of Pune.
const CORRIDOR: [[number, number], [number, number]] = [
  [18.46, 73.08],
  [19.02, 73.95],
];

// Shape tells them apart, not just colour: stations are round, candidates are diamonds.
function stationIcon(active: boolean) {
  const size = active ? 22 : 14;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="display:block;width:${size}px;height:${size}px;box-sizing:border-box;border-radius:50%;background:#b8f5d0;border:${active ? 4 : 2}px solid #101214"></span>`,
  });
}

/**
 * Cells are only a few pixels wide until zoomed in, so each pin carries its cell's colour.
 * A dashed white pin means there is nothing to measure.
 */
function candidateIcon(rank: number, active: boolean, layer: CellLayer, site: Site) {
  const size = active ? 34 : 28;
  const color = cellFill(layer, site);
  const fill = color ?? "#fff";
  const ink = color && isDark(color) ? "#fff" : "#101214";
  const line = layer !== "off" && color === null ? "dashed" : "solid";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    // Sits above the cell centre, so it does not cover a station pin there.
    iconAnchor: [size / 2, size + 6],
    html: `<span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;position:relative;width:${size}px;height:${size}px"><span data-testid="pin-fill" data-fill="${fill}" style="position:absolute;inset:4px;transform:rotate(45deg);background:${fill};border:${active ? 4 : 2}px ${line} #101214"></span><span style="position:relative;font:700 12px sans-serif;color:${ink}">${rank}</span></span>`,
  });
}

/** Brings a selection made in a list into view, without otherwise moving the map. */
function Follow({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== undefined && lng !== undefined && !map.getBounds().contains([lat, lng])) {
      map.panTo([lat, lng]);
    }
  }, [map, lat, lng]);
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
  const { stations, sites, layer, showStations, showCandidates, selected, onSelect } = props;
  const isSelected = (kind: Selection["kind"], id: number | string) =>
    selected?.kind === kind && selected.id === id;
  const target =
    selected?.kind === "station"
      ? stations.find((s) => s.id === selected.id)
      : sites.find((s) => s.h3_index === selected?.id);
  const stationIcons = useMemo(() => [stationIcon(false), stationIcon(true)], []);

  return (
    <MapContainer bounds={CORRIDOR} className="h-full w-full" scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Follow lat={target?.lat} lng={target?.lng} />
      {sites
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
                color: active ? "#101214" : "#5c6368",
                weight: active ? 4 : 1.5,
                // A dashed, empty cell means there is nothing to measure.
                dashArray: layer !== "off" && fill === null ? "4 4" : "",
                fillColor: fill ?? "#ffffff",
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
                {site.label} · {layerValue(layer, site)}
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
  );
}
