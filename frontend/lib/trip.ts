import type { StationSummary } from "@/lib/api";

export const RESERVE_PERCENT = 15;
export const AVERAGE_SPEED_KMH = 35;

export type TripPlan = {
  reachableKm: number;
  stop: StationSummary | null;
  minutesToStop: number;
  wholeCorridor: boolean;
};

/** The furthest corridor station reachable while keeping 15% of the battery in reserve. */
export function planTrip(
  stations: StationSummary[],
  batteryPercent: number,
  fullRangeKm: number,
): TripPlan {
  const reachableKm = (fullRangeKm * Math.max(batteryPercent - RESERVE_PERCENT, 0)) / 100;
  const ahead = stations
    .filter((s) => (s.corridor_km ?? 0) > 0)
    .sort((a, b) => (a.corridor_km ?? 0) - (b.corridor_km ?? 0));
  const stop = ahead.filter((s) => (s.corridor_km ?? 0) <= reachableKm).pop() ?? null;
  return {
    reachableKm,
    stop,
    minutesToStop: stop ? ((stop.corridor_km ?? 0) / AVERAGE_SPEED_KMH) * 60 : 0,
    wholeCorridor: stop !== null && stop === ahead[ahead.length - 1],
  };
}
