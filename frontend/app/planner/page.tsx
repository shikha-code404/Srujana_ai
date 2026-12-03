"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import AppHeader from "@/components/AppHeader";
import Details from "@/components/planner/Details";
import MapLegend from "@/components/planner/MapLegend";
import Outlook from "@/components/planner/Outlook";
import Preview from "@/components/planner/Preview";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap, type ForecastSeries } from "@/lib/api";
import { demandObserved, type CellLayer, type Selection } from "@/lib/planner";

const ForecastChart = dynamic(() => import("@/components/planner/ForecastChart"), { ssr: false });
const PlannerMap = dynamic(() => import("@/components/planner/PlannerMap"), {
  ssr: false,
  loading: () => <LoadingState label="Loading planner map…" />,
});

const LAYERS: [CellLayer, string][] = [
  ["demand", "Observed demand"],
  ["opportunity", "Site opportunity"],
  ["off", "No cell colour"],
];

function seriesKey(series: ForecastSeries) {
  return `${series.district}:${series.vehicle_class}`;
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="h-4 w-4 accent-foreground"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

export default function PlannerPage() {
  const [chosenSeries, setChosenSeries] = useState("");
  const [connector, setConnector] = useState("");
  const [minPower, setMinPower] = useState(0);
  const [layer, setLayer] = useState<CellLayer>("demand");
  const [showStations, setShowStations] = useState(true);
  const [showCandidates, setShowCandidates] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const mapSection = useRef<HTMLElement>(null);

  const registrations = useAsync("registrations", () =>
    unwrap(api.GET("/api/v1/analytics/registrations")),
  );
  const stations = useAsync("planner-stations", () =>
    unwrap(api.GET("/api/v1/analytics/stations")),
  );
  const sites = useAsync("recommendations", () =>
    unwrap(api.GET("/api/v1/analytics/recommendations")),
  );
  function refresh() {
    sites.reload();
    stations.reload();
  }
  const { connected } = useLiveStation("all", refresh);
  useInterval(refresh, 30_000);

  const puneCars = registrations.data?.find(
    (item) => item.district === "Pune" && item.vehicle_class === "4W",
  );
  const series =
    registrations.data?.find((item) => seriesKey(item) === chosenSeries) ??
    puneCars ??
    registrations.data?.[0];
  const visibleStations = (stations.data ?? []).filter((item) =>
    item.chargers.some(
      (charger) => (!connector || charger.connector === connector) && charger.power_kw >= minPower,
    ),
  );
  // The summary and details always describe the whole station, whatever the filters say.
  const station =
    selection?.kind === "station" ? stations.data?.find((s) => s.id === selection.id) : undefined;
  const site =
    selection?.kind === "cell" ? sites.data?.find((s) => s.h3_index === selection.id) : undefined;
  const pinHidden = station
    ? !showStations || !visibleStations.some((s) => s.id === station.id)
    : false;

  const isSelected = (kind: Selection["kind"], id: number | string) =>
    selection?.kind === kind && selection.id === id;
  function selectFromList(next: Selection) {
    setSelection(next);
    mapSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <AppHeader title="Infrastructure planning" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4">
        <div>
          <h1 className="text-2xl">Planner portal</h1>
          <p className="text-sm text-muted-foreground">Pune and the Pune–Mumbai corridor</p>
        </div>

        <section
          ref={mapSection}
          aria-labelledby="map-title"
          className="min-w-0 space-y-3 rounded-xl border p-3 sm:p-4"
        >
          <h2 id="map-title" className="text-lg">
            Demand and coverage map
          </h2>
          <div className="flex flex-wrap items-end gap-3">
            <div
              role="group"
              aria-label="Cell layer"
              className="flex flex-wrap gap-1 rounded-xl bg-muted p-1"
            >
              {LAYERS.map(([key, text]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={layer === key}
                  onClick={() => setLayer(key)}
                  className={`min-h-9 rounded-lg px-3 text-sm font-medium ${layer === key ? "bg-mint text-mint-ink" : ""}`}
                >
                  {text}
                </button>
              ))}
            </div>
            <Toggle label="Charger pins" checked={showStations} onChange={setShowStations} />
            <Toggle label="Candidate pins" checked={showCandidates} onChange={setShowCandidates} />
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
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 space-y-2">
              {/* `isolate` keeps Leaflet's layers underneath the details dialog. */}
              <div className="isolate h-96 overflow-hidden rounded-lg border lg:h-[32rem]">
                <PlannerMap
                  stations={visibleStations}
                  sites={sites.data ?? []}
                  layer={layer}
                  showStations={showStations}
                  showCandidates={showCandidates}
                  selected={selection}
                  onSelect={setSelection}
                />
              </div>
              <MapLegend layer={layer} site={sites.data?.[0]} />
            </div>
            <div className="grid content-start gap-3">
              <Preview
                station={station}
                site={site}
                hidden={pinHidden}
                onDetails={() => setDetailsOpen(true)}
                onClear={() => setSelection(null)}
              />
              {registrations.loading ? (
                <LoadingState label="Loading registration outlook…" />
              ) : (
                <Outlook series={puneCars} />
              )}
            </div>
          </div>
          {stations.data && (
            <details>
              <summary className="min-h-9 cursor-pointer text-sm">
                {visibleStations.length} matching stations (list)
              </summary>
              {visibleStations.length === 0 ? (
                <EmptyState>No station matches these filters.</EmptyState>
              ) : (
                <ul
                  aria-label="Matching stations"
                  className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3"
                >
                  {visibleStations.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected("station", item.id)}
                        onClick={() => selectFromList({ kind: "station", id: item.id })}
                        className={`min-h-11 w-full rounded-lg border px-3 py-2 text-left text-sm ${isSelected("station", item.id) ? "border-foreground bg-mint/40" : ""}`}
                      >
                        {item.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </details>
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
            {sites.data?.map((item, index) => (
              <li
                key={item.h3_index}
                aria-current={isSelected("cell", item.h3_index) || undefined}
                className={`space-y-2 rounded-xl border p-4 ${isSelected("cell", item.h3_index) ? "border-foreground bg-mint/30 ring-1 ring-foreground" : ""}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">
                    {index + 1}. {item.label}
                  </h3>
                  <span className="shrink-0 text-sm text-muted-foreground">Score {item.score}</span>
                </div>
                <p className="text-sm">
                  {demandObserved(item)
                    ? `${item.unmet_7d} unmet CCS2 requests · ${item.utilisation_7d_pct === null ? "DC utilisation unavailable" : `${item.utilisation_7d_pct}% DC utilisation`} in the last 7 days`
                    : "Demand and use unavailable: no station within 3 km"}
                </p>
                <p className="text-sm">
                  {item.nearby_fast_chargers} nearby fast chargers
                  {item.projected_4w_growth_pct !== null &&
                    ` · ${item.projected_4w_growth_pct}% projected 4W growth (${item.registration_source === "sample" ? "simulated" : "VAHAN"})`}
                </p>
                {item.registration_source === "unavailable" && (
                  <p className="text-sm text-muted-foreground">
                    Outside MH12 and MH14 registration coverage
                  </p>
                )}
                {item.mean_walk_in_wait_minutes !== null && (
                  <p className="text-sm">
                    Mean walk-in wait {item.mean_walk_in_wait_minutes} min ·{" "}
                    {item.measured_walk_ins_7d} measured
                  </p>
                )}
                {item.mean_booking_start_delay_minutes !== null && (
                  <p className="text-sm">
                    Mean booked-session start delay {item.mean_booking_start_delay_minutes} min
                  </p>
                )}
                <p className="text-sm font-medium">
                  {item.charger_count} × {item.power_kw} kW CCS2 · illustrative payback{" "}
                  {item.payback_years_low}–{item.payback_years_high} years
                </p>
                <Button
                  variant="outline"
                  className="h-10"
                  aria-label={`Show ${item.label} on the map`}
                  onClick={() => selectFromList({ kind: "cell", id: item.h3_index })}
                >
                  Show on map
                </Button>
              </li>
            ))}
          </ol>
        </section>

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
                  onChange={(event) => setChosenSeries(event.target.value)}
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

        <Details
          open={detailsOpen}
          station={station}
          site={site}
          stations={stations.data ?? []}
          sites={sites.data ?? []}
          onSelect={(next) => {
            setSelection(next);
            setDetailsOpen(false);
          }}
          onClose={() => setDetailsOpen(false)}
        />
      </main>
    </>
  );
}
