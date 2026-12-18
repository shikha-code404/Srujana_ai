"use client";
import { measurement, quantity } from "@/lib/format";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { BarChart3, Compass, LocateFixed, SlidersHorizontal, Target } from "lucide-react";
import AppShell, { type ShellNavItem } from "@/components/AppShell";
import {
  DataScopeBadge,
  LiveBadge,
  ResetFiltersButton,
  SegmentedControl,
} from "@/components/Controls";
import Details from "@/components/planner/Details";
import MapLegend from "@/components/planner/MapLegend";
import DecisionBand from "@/components/DecisionBand";
import { Twin, defaults } from "@/components/planner/Twin";
import Outlook from "@/components/planner/Outlook";
import Preview from "@/components/planner/Preview";
import { EmptyState, ErrorState, FilteredEmptyState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap, type ForecastSeries } from "@/lib/api";
import {
  siteAction,
  demandObserved,
  seriesPeriodLabel,
  type CellLayer,
  type Selection,
} from "@/lib/planner";

const ForecastChart = dynamic(() => import("@/components/planner/ForecastChart"), { ssr: false });
const PlannerMap = dynamic(() => import("@/components/planner/PlannerMap"), {
  ssr: false,
  loading: () => <LoadingState label="Loading planner map…" />,
});

const LAYERS: [CellLayer, string][] = [
  ["demand", "Observed demand"],
  ["opportunity", "Site opportunity"],
  ["off", "Chargers only"],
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
    <label className="inline-flex min-h-10 items-center gap-2 rounded-[8px] px-2 text-sm text-[#222739] sm:min-h-9">
      <input
        type="checkbox"
        className="size-4 rounded accent-[#A13E22]"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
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
  const [paneTab, setPaneTab] = useState<"sites" | "stations">("sites");
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [activeNav, setActiveNav] = useState<"map" | "sites" | "outlook">("map");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const mapSection = useRef<HTMLElement>(null);
  const paneSection = useRef<HTMLDivElement>(null);
  const outlookSection = useRef<HTMLElement>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

  const [places, setPlaces] = useState(defaults);
  const [active, setActive] = useState<number | null>(null);
  function pick(lat: number, lng: number) {
    setPlaces((old) =>
      old.map((p, i) => (i === active ? { ...p, lat: +lat.toFixed(5), lng: +lng.toFixed(5) } : p)),
    );
  }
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

  useEffect(() => {
    if (!selection) return;
    const key = `${selection.kind}:${selection.id}`;
    rowRefs.current[key]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selection, paneTab]);

  const puneCars = registrations.data?.find(
    (item) => item.district === "Pune" && item.vehicle_class === "4W",
  );
  const series =
    registrations.data?.find((item) => seriesKey(item) === chosenSeries) ??
    puneCars ??
    registrations.data?.[0];
  const leader = sites.data?.[0];
  const measured = sites.data?.filter(demandObserved) ?? [];
  const connectors = [
    ...new Set(stations.data?.flatMap((s) => s.chargers.map((c) => c.connector)) ?? []),
  ].sort();
  const visibleStations = (stations.data ?? [])
    .map((item) => ({
      ...item,
      chargers: item.chargers.filter(
        (c) => (!connector || c.connector === connector) && c.power_kw >= minPower,
      ),
    }))
    .filter((item) => item.chargers.length);
  // Full details retain the station inventory even when pins are filtered.
  const station =
    selection?.kind === "station" ? stations.data?.find((s) => s.id === selection.id) : undefined;
  const siteIndex =
    selection?.kind === "cell"
      ? (sites.data?.findIndex((s) => s.h3_index === selection.id) ?? -1)
      : -1;
  const site = siteIndex >= 0 ? sites.data?.[siteIndex] : undefined;

  const pinHidden = station
    ? !showStations || !visibleStations.some((s) => s.id === station.id)
    : site
      ? layer === "off" || !showCandidates
      : false;

  const activeFilterCount =
    (connector ? 1 : 0) +
    (minPower > 0 ? 1 : 0) +
    (!showStations ? 1 : 0) +
    (layer !== "off" && !showCandidates ? 1 : 0);

  function resetFilters() {
    setConnector("");
    setMinPower(0);
    setShowStations(true);
    setShowCandidates(true);
  }

  const isSelected = (kind: Selection["kind"], id: number | string) =>
    selection?.kind === kind && selection.id === id;

  function selectFromList(next: Selection) {
    if (next.kind === "cell") {
      if (layer === "off") setLayer("opportunity");
      setShowCandidates(true);
    } else setShowStations(true);
    setSelection(next);
    setMobileView("map");
    setActiveNav("map");
    requestAnimationFrame(() =>
      mapSection.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  const nav: ShellNavItem[] = [
    {
      id: "map",
      label: "Coverage map",
      mobileLabel: "Map",
      icon: <Compass className="size-4 shrink-0" aria-hidden />,
      active: activeNav === "map",
      onClick: () => {
        setActiveNav("map");
        setMobileView("map");
        mapSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    },
    {
      id: "sites",
      label: "Ranked sites",
      mobileLabel: "Sites",
      icon: <Target className="size-4 shrink-0" aria-hidden />,
      active: activeNav === "sites",
      onClick: () => {
        setActiveNav("sites");
        setPaneTab("sites");
        setMobileView("list");
        requestAnimationFrame(() =>
          paneSection.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
      },
    },
    {
      id: "outlook",
      label: "Registration outlook",
      mobileLabel: "Outlook",
      icon: <BarChart3 className="size-4 shrink-0" aria-hidden />,
      active: activeNav === "outlook",
      onClick: () => {
        setActiveNav("outlook");
        outlookSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    },
  ];

  return (
    <AppShell
      layout="operator"
      pageTitle="Network planning"
      pageSubtitle="Compare CCS2 demand over seven days with the regional registration forecast."
      roleTag="Operations & Planning"
      nav={nav}
      contextActions={
        <LiveBadge
          connected={connected}
          liveText="Live demand updates"
          offlineText="Reconnecting to live demand"
        />
      }
    >
      <div className="grid gap-6">
        {leader && (
          <DecisionBand
            label="Highest ranked site"
            title={leader.label + " · " + leader.score + "/100"}
            description={siteAction(leader) + "."}
            metrics={[
              ["Sites with data", measured.length + " / " + sites.data?.length],
              [
                "Unmet CCS2 · 7 days",
                measured.length ? measured.reduce((n, s) => n + s.unmet_7d, 0) : "—",
              ],
            ]}
            action="Inspect score"
            onClick={() => {
              setSelection({ kind: "cell", id: leader.h3_index });
              setDetailsOpen(true);
            }}
          />
        )}

        <section
          ref={mapSection}
          aria-labelledby="map-title"
          className="grid scroll-mt-24 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]"
        >
          {/* Left: Map Canvas + Toolbar + Separate Demand & Opportunity Legends */}
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8D0C0] bg-[#FFFCF6] p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="map-title" className="sr-only">
                  Demand and coverage map
                </h2>
                <SegmentedControl
                  label="Cell layer"
                  value={layer}
                  options={LAYERS}
                  onChange={(value) => {
                    setLayer(value);
                    if (value === "off") {
                      setShowStations(true);
                      setPaneTab("stations");
                      if (selection?.kind === "cell") setSelection(null);
                    } else setPaneTab("sites");
                  }}
                  size="sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Mobile View Switch + Grouped Filters Trigger */}
                <div className="flex items-center gap-2 lg:hidden">
                  <SegmentedControl
                    label="Planner view"
                    value={mobileView}
                    options={[
                      ["map", "Map"],
                      ["list", "List"],
                    ]}
                    onChange={(next) => {
                      setMobileView(next);
                      setActiveNav(next === "list" ? "sites" : "map");
                    }}
                    size="sm"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    aria-expanded={filtersOpen}
                    onClick={() => setFiltersOpen((v) => !v)}
                  >
                    <SlidersHorizontal className="size-3.5" aria-hidden />
                    <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                  </Button>
                </div>

                {/* Desktop Inline Filters */}
                <div className="hidden flex-wrap items-center gap-2 lg:flex">
                  <Toggle label="Charger pins" checked={showStations} onChange={setShowStations} />
                  {layer !== "off" && (
                    <Toggle
                      label="Candidate pins"
                      checked={showCandidates}
                      onChange={setShowCandidates}
                    />
                  )}
                  <NativeSelect
                    aria-label="Connector"
                    size="sm"
                    value={connector}
                    onChange={(event) => setConnector(event.target.value)}
                  >
                    <NativeSelectOption value="">All connectors</NativeSelectOption>
                    {connectors.map((name) => (
                      <NativeSelectOption key={name} value={name}>
                        {name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    aria-label="Minimum power"
                    size="sm"
                    value={minPower}
                    onChange={(event) => setMinPower(Number(event.target.value))}
                  >
                    <NativeSelectOption value={0}>Any power</NativeSelectOption>
                    <NativeSelectOption value={30}>30 kW+</NativeSelectOption>
                    <NativeSelectOption value={50}>50 kW+</NativeSelectOption>
                    <NativeSelectOption value={60}>60 kW+</NativeSelectOption>
                  </NativeSelect>
                  <ResetFiltersButton count={activeFilterCount} onReset={resetFilters} />
                </div>
              </div>

              {/* Mobile Collapsible Filter Tray */}
              {filtersOpen && (
                <div className="grid w-full gap-2.5 border-t border-[#D8D0C0] pt-2.5 lg:hidden">
                  <div className="flex flex-wrap gap-2">
                    <Toggle
                      label="Charger pins"
                      checked={showStations}
                      onChange={setShowStations}
                    />
                    {layer !== "off" && (
                      <Toggle
                        label="Candidate pins"
                        checked={showCandidates}
                        onChange={setShowCandidates}
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="grid gap-1 text-xs font-medium text-[#5C6158]">
                      Connector
                      <NativeSelect
                        size="sm"
                        className="w-full"
                        value={connector}
                        onChange={(event) => setConnector(event.target.value)}
                      >
                        <NativeSelectOption value="">All connectors</NativeSelectOption>
                        {connectors.map((name) => (
                          <NativeSelectOption key={name} value={name}>
                            {name}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-[#5C6158]">
                      Minimum power
                      <NativeSelect
                        size="sm"
                        className="w-full"
                        value={minPower}
                        onChange={(event) => setMinPower(Number(event.target.value))}
                      >
                        <NativeSelectOption value={0}>Any power</NativeSelectOption>
                        <NativeSelectOption value={30}>30 kW+</NativeSelectOption>
                        <NativeSelectOption value={50}>50 kW+</NativeSelectOption>
                        <NativeSelectOption value={60}>60 kW+</NativeSelectOption>
                      </NativeSelect>
                    </label>
                  </div>
                  <ResetFiltersButton count={activeFilterCount} onReset={resetFilters} />
                </div>
              )}
            </div>

            <Twin
              {...{ places, setPlaces, active, pick }}
              setActive={(next) => {
                setActive(next);
                if (next !== null) {
                  setMobileView("map");
                  setActiveNav("map");
                }
              }}
            />
            {stations.error && <ErrorState message={stations.error} onRetry={stations.reload} />}

            <div className={mobileView === "list" ? "hidden lg:block" : "block"}>
              {(connector || minPower > 0) && (
                <p className="text-xs text-muted-ink">
                  Filters affect station pins and charger counts. Site scores and full inventories
                  stay unchanged.
                </p>
              )}
              {/* `isolate` keeps Leaflet's layers underneath dialogs and mobile sheets. */}
              <div className="relative isolate h-[56dvh] min-h-[360px] overflow-hidden rounded-2xl border border-[#D8D0C0] bg-[#FFFCF6] lg:h-[calc(100dvh-18.5rem)] lg:min-h-[460px] lg:max-h-[600px]">
                <PlannerMap
                  twin={active === null ? undefined : { places, pick }}
                  stations={visibleStations}
                  sites={sites.data ?? []}
                  layer={layer}
                  showStations={showStations}
                  showCandidates={layer !== "off" && showCandidates}
                  selected={selection}
                  fitSignal={fitSignal}
                  onSelect={(next) => {
                    if (active === null || !next) {
                      setSelection(next);
                      if (next) setPaneTab(next.kind === "cell" ? "sites" : "stations");
                      return;
                    }
                    const point =
                      next.kind === "station"
                        ? visibleStations.find((s) => s.id === next.id)
                        : sites.data?.find((s) => s.h3_index === next.id);
                    if (point) pick(point.lat, point.lng);
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setFitSignal((n) => n + 1)}
                  className="absolute top-3 right-3 z-[450] bg-[#FFFCF6]/95 shadow-md backdrop-blur-xs hover:bg-[#FFFCF6]"
                >
                  <LocateFixed className="size-3.5 text-[#A13E22]" aria-hidden />
                  <span>Fit corridor</span>
                </Button>
              </div>
              <div className="mt-2.5">
                <MapLegend layer={layer} site={sites.data?.[0]} />
              </div>
            </div>
          </div>

          {/* Right: 360px Inspection Pane (Summary + Ranked Sites + Stations List) */}
          <aside
            aria-label="Site inspection and rankings"
            className="min-w-0 space-y-3 lg:flex lg:h-[max(38rem,calc(100dvh-10rem))] lg:flex-col"
          >
            {active === null && (
              <div
                className={
                  mobileView === "list" || activeNav === "outlook"
                    ? "hidden lg:contents"
                    : "contents"
                }
              >
                <Preview
                  station={visibleStations.find((s) => s.id === station?.id) ?? station}
                  site={site}
                  rank={siteIndex >= 0 ? siteIndex + 1 : undefined}
                  hidden={pinHidden}
                  onDetails={() => setDetailsOpen(true)}
                  onClear={() => setSelection(null)}
                />
              </div>
            )}

            <div
              id="planner-sites"
              ref={paneSection}
              className={`min-h-0 scroll-mt-24 flex-1 flex-col gap-3 rounded-2xl border border-[#D8D0C0] bg-[#FFFCF6] p-3 ${
                mobileView === "map" ? "hidden lg:flex" : "flex"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D0C0] pb-2.5">
                <SegmentedControl
                  label="Inspection list"
                  value={paneTab}
                  options={[
                    ["sites", `Ranked sites (${sites.data?.length ?? 0})`],
                    ["stations", `Stations (${visibleStations.length})`],
                  ]}
                  onChange={setPaneTab}
                  size="sm"
                />
                {paneTab === "sites" && (
                  <span className="text-xs text-[#5C6158]">
                    {connected ? "Auto-updating" : "Reconnecting"}
                  </span>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                {paneTab === "sites" ? (
                  <>
                    {sites.loading && <LoadingState label="Loading site recommendations…" />}
                    {sites.error && <ErrorState message={sites.error} onRetry={sites.reload} />}
                    {sites.data?.length === 0 && (
                      <EmptyState>No candidate sites have been loaded.</EmptyState>
                    )}
                    <ol aria-label="Ranked candidate sites" className="grid gap-2.5">
                      {sites.data?.map((item, index) => {
                        const selectedRow = isSelected("cell", item.h3_index);
                        return (
                          <li
                            key={item.h3_index}
                            ref={(el) => {
                              rowRefs.current[`cell:${item.h3_index}`] = el;
                            }}
                            aria-current={selectedRow || undefined}
                            className={`space-y-2 rounded-2xl border p-3 transition ${
                              selectedRow
                                ? "border-[#A13E22] bg-[#FAF0E1] ring-1 ring-[#A13E22]"
                                : "border-[#D8D0C0] bg-[#FFFCF6] hover:border-[#A13E22]/50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-bold text-[#252925]">
                                {index + 1}. {item.label}
                              </h3>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                                  selectedRow
                                    ? "bg-[#642962] text-white"
                                    : "bg-[#F3EAF3] text-[#642962]"
                                }`}
                              >
                                Score {quantity(item.score)}
                              </span>
                            </div>

                            <p className="text-xs text-[#252925] tabular-nums">
                              {demandObserved(item)
                                ? `${item.unmet_7d} unmet CCS2 requests · ${
                                    item.utilisation_7d_pct === null
                                      ? "CCS2 utilisation unavailable"
                                      : `${measurement(item.utilisation_7d_pct)}% CCS2 utilisation`
                                  } in 7d`
                                : "Demand and use unavailable: no station within 3 km"}
                            </p>

                            <p className="text-xs text-[#5C6158] tabular-nums">
                              {item.nearby_fast_chargers} nearby fast CCS2
                              {item.projected_4w_growth_pct !== null
                                ? ` · ${measurement(item.projected_4w_growth_pct)}% 4W growth (${
                                    item.registration_source === "sample" ? "simulated" : "VAHAN"
                                  })`
                                : " · Growth unavailable"}
                            </p>

                            {item.mean_walk_in_wait_minutes !== null && (
                              <p className="text-xs text-[#252925] tabular-nums">
                                Mean walk-in wait {quantity(item.mean_walk_in_wait_minutes)} min ·{" "}
                                {item.measured_walk_ins_7d} measured
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <p className="w-full text-sm font-medium text-pine">
                                {siteAction(item)}
                              </p>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={"Inspect " + item.label}
                                onClick={() => {
                                  setSelection({ kind: "cell", id: item.h3_index });
                                  setDetailsOpen(true);
                                }}
                              >
                                Score details
                              </Button>
                              <Button
                                size="sm"
                                variant={selectedRow ? "default" : "outline"}
                                aria-label={`Show ${item.label} on the map`}
                                onClick={() => selectFromList({ kind: "cell", id: item.h3_index })}
                              >
                                {selectedRow ? "Selected" : "Show on map"}
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                ) : (
                  <>
                    {stations.loading && <LoadingState label="Loading stations…" />}
                    {!stations.loading && visibleStations.length === 0 && (
                      <FilteredEmptyState
                        message="No stations match your active connector or minimum power filters."
                        onReset={resetFilters}
                      />
                    )}
                    <ul aria-label="Matching stations" className="grid gap-2">
                      {visibleStations.map((item) => {
                        const selectedRow = isSelected("station", item.id);
                        const free = item.chargers.filter((c) => c.status === "available").length;
                        const maxKw = Math.max(0, ...item.chargers.map((c) => c.power_kw));
                        return (
                          <li
                            key={item.id}
                            ref={(el) => {
                              rowRefs.current[`station:${item.id}`] = el;
                            }}
                          >
                            <button
                              type="button"
                              aria-pressed={selectedRow}
                              onClick={() => selectFromList({ kind: "station", id: item.id })}
                              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                                selectedRow
                                  ? "border-[#A13E22] bg-[#FAF0E1] ring-1 ring-[#A13E22]"
                                  : "border-[#D8D0C0] bg-[#FFFCF6] hover:border-[#A13E22]/50"
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#252925]">{item.name}</p>
                                <p className="truncate text-xs text-[#5C6158] tabular-nums">
                                  {item.chargers.length} chargers · up to {maxKw} kW
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full border border-[#A5CEB9] bg-[#E3EFE8] px-2 py-0.5 text-xs font-semibold text-[#134D32] tabular-nums">
                                {free}/{item.chargers.length} available
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </div>
            </div>
          </aside>
        </section>

        {/* Dedicated Registration Outlook Section */}
        <section
          ref={outlookSection}
          id="outlook"
          aria-labelledby="registrations-title"
          className="min-w-0 scroll-mt-24 space-y-4 rounded-2xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D8D0C0] pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="registrations-title" className="font-serif text-3xl font-normal text-pine">
                  EV registrations and two-year outlook
                </h2>
                {series && (
                  <DataScopeBadge tone={series.sample ? "sample" : "verified"}>
                    {series.sample
                      ? "Simulated registrations · MH12 and MH14 pilot scope"
                      : "VAHAN registrations · MH12 and MH14 combined"}
                  </DataScopeBadge>
                )}
              </div>
              {series && (
                <p className="text-xs text-[#5C6158] tabular-nums sm:text-sm">
                  {seriesPeriodLabel(series)} · Combined Pune (MH12) &amp; Pimpri-Chinchwad (MH14)
                  scope
                </p>
              )}
            </div>
            {series && (
              <label className="grid gap-1 text-xs font-medium text-[#5C6158]">
                Vehicle class
                <NativeSelect
                  size="sm"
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
          {series && (
            <>
              <Outlook series={series} />
              <ForecastChart series={series} />
            </>
          )}
        </section>

        <Details
          open={detailsOpen}
          station={station}
          site={site}
          stations={stations.data ?? []}
          sites={sites.data ?? []}
          onSelect={(next) => {
            selectFromList(next);
            setDetailsOpen(false);
          }}
          onClose={() => {
            setDetailsOpen(false);
            if (selection) selectFromList(selection);
          }}
        />
      </div>
    </AppShell>
  );
}
