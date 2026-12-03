"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import AppHeader from "@/components/AppHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap, type ForecastSeries } from "@/lib/api";

const ForecastChart = dynamic(() => import("@/components/planner/ForecastChart"), { ssr: false });
const PlannerMap = dynamic(() => import("@/components/planner/PlannerMap"), {
  ssr: false,
  loading: () => <LoadingState label="Loading planner map…" />,
});

function seriesKey(series: ForecastSeries) {
  return `${series.district}:${series.vehicle_class}`;
}

export default function PlannerPage() {
  const [selected, setSelected] = useState("");
  const [connector, setConnector] = useState("");
  const [minPower, setMinPower] = useState(0);
  const registrations = useAsync("registrations", () =>
    unwrap(api.GET("/api/v1/analytics/registrations")),
  );
  const stations = useAsync("planner-stations", () =>
    unwrap(api.GET("/api/v1/analytics/stations")),
  );
  const sites = useAsync("recommendations", () =>
    unwrap(api.GET("/api/v1/analytics/recommendations")),
  );
  const { connected } = useLiveStation("all", sites.reload);
  useInterval(sites.reload, 30_000);

  const series =
    registrations.data?.find((item) => seriesKey(item) === selected) ??
    registrations.data?.find((item) => item.district === "Pune" && item.vehicle_class === "4W") ??
    registrations.data?.[0];
  const visibleStations = (stations.data ?? []).flatMap((station) => {
    const chargers = station.chargers.filter(
      (charger) => (!connector || charger.connector === connector) && charger.power_kw >= minPower,
    );
    return chargers.length ? [{ ...station, chargers }] : [];
  });

  return (
    <>
      <AppHeader title="Infrastructure planning" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4">
        <div>
          <h1 className="text-2xl">Planner portal</h1>
          <p className="text-sm text-muted-foreground">Pune and the Pune–Mumbai corridor</p>
        </div>

        <section
          aria-labelledby="registrations-title"
          className="min-w-0 space-y-3 rounded-xl border p-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="registrations-title" className="text-lg">
                EV registrations and two-year outlook
              </h2>
              {series && (
                <p className="text-sm text-muted-foreground">
                  {series.sample
                    ? "Simulated registrations · MH12 and MH14 pilot scope"
                    : "VAHAN registrations · MH12 and MH14"}
                </p>
              )}
            </div>
            {series && (
              <label className="grid gap-1 text-sm">
                Vehicle type
                <NativeSelect
                  value={seriesKey(series)}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  {registrations.data?.map((item) => (
                    <NativeSelectOption key={seriesKey(item)} value={seriesKey(item)}>
                      {item.district} · {item.vehicle_class}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
            )}
          </div>
          {registrations.loading && <LoadingState label="Loading EV registrations…" />}
          {registrations.error && (
            <ErrorState message={registrations.error} onRetry={registrations.reload} />
          )}
          {registrations.data?.length === 0 && (
            <EmptyState>No registration data is available.</EmptyState>
          )}
          {series && <ForecastChart series={series} />}
        </section>

        <section aria-labelledby="map-title" className="min-w-0 space-y-3 rounded-xl border p-4">
          <h2 id="map-title" className="text-lg">
            Charger coverage and candidate cells
          </h2>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">
              Connector
              <NativeSelect
                value={connector}
                onChange={(event) => setConnector(event.target.value)}
              >
                <NativeSelectOption value="">All connectors</NativeSelectOption>
                <NativeSelectOption value="CCS2">CCS2</NativeSelectOption>
                <NativeSelectOption value="Type 2">Type 2</NativeSelectOption>
                <NativeSelectOption value="CHAdeMO">CHAdeMO</NativeSelectOption>
              </NativeSelect>
            </label>
            <label className="grid gap-1 text-sm">
              Minimum power
              <NativeSelect
                value={minPower}
                onChange={(event) => setMinPower(Number(event.target.value))}
              >
                <NativeSelectOption value={0}>Any power</NativeSelectOption>
                <NativeSelectOption value={30}>30 kW</NativeSelectOption>
                <NativeSelectOption value={50}>50 kW</NativeSelectOption>
                <NativeSelectOption value={60}>60 kW</NativeSelectOption>
              </NativeSelect>
            </label>
          </div>
          {stations.error && <ErrorState message={stations.error} onRetry={stations.reload} />}
          <div className="h-80 overflow-hidden rounded-lg border sm:h-96">
            <PlannerMap stations={visibleStations} sites={sites.data ?? []} />
          </div>
          {stations.data && (
            <p className="text-sm text-muted-foreground">
              {visibleStations.length} matching stations · Teal markers show stations, purple cells
              show candidate areas
            </p>
          )}
        </section>

        <section aria-labelledby="site-title" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="site-title" className="text-lg">
              Site recommendations
            </h2>
            <p className="text-sm text-muted-foreground">
              {connected ? "Live demand updates" : "Reconnecting to live demand"}
            </p>
          </div>
          {sites.loading && <LoadingState label="Loading site recommendations…" />}
          {sites.error && <ErrorState message={sites.error} onRetry={sites.reload} />}
          {sites.data?.length === 0 && (
            <EmptyState>No candidate sites have been loaded.</EmptyState>
          )}
          <ol aria-label="Ranked candidate sites" className="grid gap-3 sm:grid-cols-2">
            {sites.data?.map((site, index) => (
              <li key={site.h3_index} className="space-y-2 rounded-xl border p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">
                    {index + 1}. {site.label}
                  </h3>
                  <span className="shrink-0 text-sm text-muted-foreground">Score {site.score}</span>
                </div>
                <p className="text-sm">
                  {site.unmet_7d} unmet CCS2 requests · {site.utilisation_7d_pct}% DC utilisation in
                  the last 7 days
                </p>
                <p className="text-sm">
                  {site.nearby_fast_chargers} nearby fast chargers
                  {site.projected_4w_growth_pct !== null &&
                    ` · ${site.projected_4w_growth_pct}% projected 4W growth (${site.registration_source === "sample" ? "simulated" : "VAHAN"})`}
                </p>
                {site.registration_source === "unavailable" && (
                  <p className="text-sm text-muted-foreground">
                    Outside MH12 and MH14 registration coverage
                  </p>
                )}
                {site.mean_walk_in_wait_minutes !== null && (
                  <p className="text-sm">
                    Mean walk-in wait {site.mean_walk_in_wait_minutes} min ·{" "}
                    {site.measured_walk_ins_7d} measured
                  </p>
                )}
                {site.mean_booking_start_delay_minutes !== null && (
                  <p className="text-sm">
                    Mean booked-session start delay {site.mean_booking_start_delay_minutes} min
                  </p>
                )}
                <p className="text-sm font-medium">
                  {site.charger_count} × {site.power_kw} kW CCS2 · illustrative payback{" "}
                  {site.payback_years_low}–{site.payback_years_high} years
                </p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </>
  );
}
