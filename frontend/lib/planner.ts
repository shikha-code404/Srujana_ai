import type { PlannerStation, SiteRecommendation } from "@/lib/api";
import { formatDay } from "@/lib/format";

// The API client widens the [lat, lng] pairs to number arrays.
export type Site = Omit<SiteRecommendation, "boundary"> & { boundary: number[][] };

export type Selection = { kind: "station"; id: number } | { kind: "cell"; id: string };
export type CellLayer = "demand" | "opportunity" | "off";

export type Bin = { label: string; color: string; from: number };

// Two separate one-hue ordinal ramps, so demand is never read on the score's scale.
export const DEMAND_BINS: Bin[] = [
  { label: "0", color: "#f1f2f3", from: 0 },
  { label: "1", color: "#f09a5a", from: 1 },
  { label: "2–3", color: "#cc5a14", from: 2 },
  { label: "4 or more", color: "#823708", from: 4 },
];
export const SCORE_BINS: Bin[] = [
  { label: "under 35", color: "#84b9f3", from: 0 },
  { label: "35–49", color: "#338ced", from: 35 },
  { label: "50–64", color: "#1b64be", from: 50 },
  { label: "65 or more", color: "#0e3d7e", from: 65 },
];

/** Whether white text reads better than black on this ramp step. */
export const isDark = (color: string) =>
  [DEMAND_BINS[2], DEMAND_BINS[3], SCORE_BINS[2], SCORE_BINS[3]].some((b) => b.color === color);

export const binFor = (bins: Bin[], value: number) =>
  [...bins].reverse().find((bin) => value >= bin.from) ?? bins[0];

/** A cell with no station nearby has nothing recording demand: unavailable, not zero. */
export const demandObserved = (site: Site) => site.station_ids.length > 0;

export function layerValue(layer: CellLayer, site: Site): string {
  if (layer === "demand") {
    return demandObserved(site) ? `${site.unmet_7d} unmet requests` : "demand unavailable";
  }
  return `score ${site.score}`;
}

export function cellFill(layer: CellLayer, site: Site): string | null {
  if (layer === "off") return null;
  if (layer === "opportunity") return binFor(SCORE_BINS, site.score).color;
  return demandObserved(site) ? binFor(DEMAND_BINS, site.unmet_7d).color : null;
}

export const windowLabel = (site: Site) =>
  `${formatDay(site.window_start)} to ${formatDay(site.window_end)}`;

export function stationSummary(station: PlannerStation) {
  const total = station.chargers.length;
  const free = station.chargers.filter((c) => c.status === "available").length;
  const reporting = station.chargers.some((c) => c.status !== "offline");
  return {
    count: total,
    connectors: [...new Set(station.chargers.map((c) => c.connector))].join(", ") || "none",
    maxPower: Math.max(0, ...station.chargers.map((c) => c.power_kw)),
    availability: reporting ? `${free} of ${total} free now` : "Live availability unavailable",
  };
}

export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(month),
  );

export function sourceLabel(source: Site["registration_source"]) {
  if (source === "vahan") return "VAHAN";
  return source === "sample" ? "simulated" : "unavailable";
}
