import { quantity } from "@/lib/format";
import type { ForecastSeries, PlannerStation, SiteRecommendation } from "@/lib/api";
import { formatDay } from "@/lib/format";

// The API client widens the [lat, lng] pairs to number arrays.
export type Site = Omit<SiteRecommendation, "boundary"> & { boundary: number[][] };

export type Selection = { kind: "station"; id: number } | { kind: "cell"; id: string };
export type CellLayer = "demand" | "opportunity" | "off";

export type Bin = { label: string; color: string; from: number };

// Two separate one-hue ordinal ramps: amber for observed demand, deep plum for site opportunity (no royal blue).
export const DEMAND_BINS: Bin[] = [
  { label: "0", color: "#F3EFE6", from: 0 },
  { label: "1", color: "#EBB471", from: 1 },
  { label: "2–3", color: "#C46514", from: 2 },
  { label: "4 or more", color: "#873A08", from: 4 },
];
export const SCORE_BINS: Bin[] = [
  { label: "under 35", color: "#E3CFE2", from: 0 },
  { label: "35–49", color: "#B886B6", from: 35 },
  { label: "50–64", color: "#7C3B7A", from: 50 },
  { label: "65 or more", color: "#541F53", from: 65 },
];

/** Whether white text reads better than dark ink on this ramp step. */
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
  return `score ${quantity(site.score)}`;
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
    availability: reporting ? `${free} of ${total} available` : "Live availability unavailable",
  };
}

export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(month),
  );

export function seriesPeriodLabel(series: ForecastSeries): string {
  const first = series.history[0]?.month;
  const lastHistory = series.history.at(-1)?.month;
  const lastForecast = series.forecast.at(-1)?.month;
  if (!first || !lastHistory) return "No historical observations";
  const historySpan = `${formatMonth(first)} – ${formatMonth(lastHistory)}`;
  return lastForecast
    ? `History ${historySpan} · Forecast through ${formatMonth(lastForecast)}`
    : `History ${historySpan}`;
}

export function sourceLabel(source: Site["registration_source"]) {
  if (source === "vahan") return "VAHAN";
  return source === "sample" ? "simulated" : "unavailable";
}

/** Synthesizes the primary ranking reason from available score drivers without inventing fields. */
export function rankRationale(site: Site, rank: number): string {
  const top = [...site.score_parts]
    .filter((part) => part.available && part.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 2)
    .map((part) => part.label.toLowerCase());
  const observedText = demandObserved(site)
    ? `${site.unmet_7d} unmet CCS2 ${site.unmet_7d === 1 ? "request" : "requests"} in 7 days`
    : "no nearby stations to measure live demand";
  if (top.length === 0) {
    return `Ranks #${rank} overall (${quantity(site.score)}/100) with ${observedText}.`;
  }
  return `Ranks #${rank} (${quantity(site.score)}/100) primarily on ${top.join(" and ")}, with ${observedText}.`;
}

export function siteAction(site: Site) {
  if (!demandObserved(site)) return "Survey local demand before sizing the site";
  if (site.unmet_7d > 0)
    return site.nearby_fast_chargers
      ? "Check rejected slots against peak usage"
      : "Investigate unmet demand for fast charging";
  if (!site.nearby_fast_chargers) return "Check access to fast charging";
  if (site.mean_walk_in_wait_minutes) return "Review walk-in delays before adding capacity";
  return "Monitor usage before expanding";
}
