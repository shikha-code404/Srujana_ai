"use client";
import { measurement } from "@/lib/format";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, MapPin, RefreshCw } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";
import { formatRupees } from "@/lib/format";
import { stationHref } from "@/lib/routes";

export default function HomeDriverPreview() {
  const [selected, setSelected] = useState<number>();
  const stations = useAsync("home-corridor", () =>
    unwrap(api.GET("/api/v1/stations", { params: { query: { corridor: "pune-mumbai" } } })),
  );
  const current =
    stations.data?.find((s) => s.id === selected) ??
    stations.data?.find((s) => s.short_name === "Lonavala") ??
    stations.data?.[0];
  const detail = useAsync(current ? String(current.id) : null, () =>
    unwrap(
      api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: current!.id } } }),
    ),
  );
  if (!current)
    return (
      <div className="mt-6 flex min-h-24 items-center gap-4 text-muted-ink" role="status">
        {stations.loading ? "Loading corridor stations…" : "Station information is unavailable."}
        {!stations.loading && (
          <button className="font-semibold text-burnt underline" onClick={stations.reload}>
            Try again
          </button>
        )}
      </div>
    );

  const chargers = detail.data?.chargers ?? [];
  const available = chargers.filter((c) => c.status === "available").length;
  const offline = chargers.length > 0 && chargers.every((c) => c.status === "offline");
  return (
    <>
      <p className="mt-2 text-muted-ink">
        Choose a pilot station to check its bays and tariffs. Distances are measured from Pune.
      </p>
      <select
        aria-label="Corridor station"
        className="my-5 min-h-12 w-full rounded-xl border border-warm-border bg-paper px-3 font-semibold lg:hidden"
        value={current.id}
        onChange={(event) => setSelected(Number(event.target.value))}
      >
        {stations.data?.map((station) => (
          <option key={station.id} value={station.id}>
            {station.short_name} · {measurement(station.corridor_km)} km
          </option>
        ))}
      </select>
      <div
        role="group"
        aria-label="Corridor stations"
        className="mt-7 hidden overflow-x-auto pb-4 lg:flex"
      >
        {stations.data?.map((station) => {
          const active = station.id === current.id;
          return (
            <button
              key={station.id}
              aria-pressed={active}
              onClick={() => setSelected(station.id)}
              className="group relative flex min-w-24 flex-1 cursor-pointer flex-col items-center gap-1 py-2 text-sm text-muted-ink before:absolute before:inset-x-0 before:top-[19px] before:h-0.5 before:bg-warm-border first:before:left-1/2 last:before:right-1/2 focus-visible:outline-offset-[-2px] aria-pressed:text-burnt"
            >
              <span className="relative mb-2 grid size-6 place-items-center rounded-full bg-paper group-aria-pressed:bg-burnt">
                <span className="size-3 rounded-full border-2 border-pine bg-paper group-hover:border-burnt group-aria-pressed:border-paper" />
              </span>
              <strong>{station.short_name}</strong>
              <span className="text-xs tabular-nums">{measurement(station.corridor_km)} km</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-warm-border bg-limestone p-5 sm:p-7">
        <div aria-live="polite">
          <h3 className="flex items-center gap-2 text-xl font-semibold">
            <MapPin size={20} className="shrink-0 text-burnt" aria-hidden />
            {current.name}
          </h3>
          <p className="mt-1 text-sm text-muted-ink">{current.operator_name}</p>
        </div>
        <div className="text-sm" aria-live="polite">
          {detail.loading ? (
            "Checking bays…"
          ) : detail.error || !chargers.length ? (
            "Bay details unavailable"
          ) : (
            <>
              <p className="font-semibold">
                {offline
                  ? "Chargers offline"
                  : `${available} of ${chargers.length} bays available now`}
              </p>
              <p className="mt-1 text-muted-ink">
                {[...new Set(chargers.map((c) => c.connector))].join(" · ")} · Up to{" "}
                {Math.max(...chargers.map((c) => c.power_kw))} kW · From{" "}
                {formatRupees(Math.min(...chargers.map((c) => c.price_per_kwh)))}/kWh
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={detail.reload}
            aria-label="Refresh bay details"
            className="grid size-11 place-items-center rounded-full border border-warm-border hover:bg-paper"
          >
            <RefreshCw size={16} aria-hidden />
          </button>
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-burnt hover:underline"
            href={stationHref(current.id)}
          >
            View station <ArrowUpRight size={17} aria-hidden />
          </Link>
        </div>
      </div>
    </>
  );
}
