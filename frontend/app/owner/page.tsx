"use client";
import { measurement } from "@/lib/format";

import dynamic from "next/dynamic";
import Link from "@/components/WorkspaceLink";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ResetFiltersButton, SegmentedControl } from "@/components/Controls";
import { ErrorState, FilteredEmptyState, MapWorkspaceSkeleton } from "@/components/States";
import StationList from "@/components/StationList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap, type Connector, type PlaceMatch, type StationSummary } from "@/lib/api";
import { formatRupees } from "@/lib/format";
import { stationHref } from "@/lib/routes";
import { appPath } from "@/lib/target";
import { DEFAULT_PLACE, findPlace, OWNER_LANDMARKS, PLACES } from "@/lib/places";

import { useDeviceLocation } from "@/hooks/useDeviceLocation";

const StationMap = dynamic(() => import("@/components/StationMap"), {
  ssr: false,
  loading: () => <MapWorkspaceSkeleton label="Loading map…" />,
});

const CONNECTORS: Connector[] = ["CCS2", "Type 2", "CHAdeMO", "LECCS", "Type 6", "Proprietary"];
const QUICK_PLACES = ["Shivajinagar", "Baner", "Hinjewadi", "Talegaon", "Lonavala", "Panvel"];
const RADIUS_KM = 15;
const NEXON_DEMO_ORIGIN = { lat: 18.7443, lng: 73.4806, name: "Malavli" };
const NEXON_DEMO_LOCATION = "Near Malavli · simulated location";

function DriverStationPreview({
  station,
  connectorFilter,
  returnQuery,
  onClear,
}: {
  station: StationSummary;
  connectorFilter: Connector | "";
  returnQuery: string;
  onClear: () => void;
}) {
  const detail = useAsync(`owner-preview-${station.id}`, () =>
    unwrap(
      api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: station.id } } }),
    ),
  );

  const chargers = (detail.data?.chargers ?? []).filter((c) => c.compatible !== false);
  const connectors = [...new Set(chargers.map((c) => c.connector))];
  const maxKw = chargers.length ? Math.max(...chargers.map((c) => c.power_kw)) : null;
  const prices = chargers.map((c) => c.price_per_kwh);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;
  const priceLabel =
    minPrice === null || maxPrice === null
      ? detail.loading
        ? "Loading…"
        : "Unavailable"
      : minPrice === maxPrice
        ? `${formatRupees(minPrice)}/kWh`
        : `${formatRupees(minPrice)}–${formatRupees(maxPrice)}/kWh`;

  const hasFree = station.free_charger_count > 0;
  const distanceLabel =
    station.distance_km != null
      ? `${station.distance_km.toFixed(2)} km away`
      : station.corridor_km != null
        ? `km ${measurement(station.corridor_km)} from Pune`
        : station.address;

  const params = new URLSearchParams();
  if (connectorFilter) params.set("connector", connectorFilter);
  if (returnQuery) params.set("back", returnQuery);
  const href = stationHref(station.id, params);

  return (
    <section
      aria-label="Selected station"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[460] space-y-2.5 rounded-xl border border-[#A13E22] bg-[#FFFCF6] p-3.5 shadow-xl lg:static lg:z-auto lg:border-[#D8D0C0] lg:p-4 lg:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-[16px] font-bold text-[#252925]">{station.name}</h2>
            <p className="text-xs text-muted-foreground">Operated by {station.operator_name}</p>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                hasFree
                  ? "border-[#A5CEB9] bg-[#E3EFE8] text-[#134D32]"
                  : "border-[#D8D0C0] bg-[#EAE3D3] text-[#5C6158]"
              }`}
            >
              {hasFree ? (
                <CheckCircle2 className="size-3" aria-hidden />
              ) : (
                <Clock className="size-3" aria-hidden />
              )}
              <span>
                {station.free_charger_count}/{station.charger_count} available
              </span>
            </span>
          </div>
          <p className="text-[13px] text-[#5C6158] tabular-nums">{distanceLabel}</p>
          <p
            className="text-xs text-muted-foreground"
            title="An operator-submitted amenities assessment, separate from customer reviews."
          >
            Nearby amenities · {station.amenities_rating}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close station summary"
          title="Close station summary"
          onClick={onClear}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] text-[#5C6158] hover:bg-[#EAE3D3] hover:text-[#252925] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/85 px-3 py-2 text-[13px]">
        <div>
          <dt className="text-[12px] text-[#5C6158]">Connector</dt>
          <dd className="mt-0.5 font-semibold text-[#252925]">
            {connectors.length > 0
              ? connectors.join(", ")
              : detail.loading
                ? "Loading…"
                : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-[#5C6158]">Max power</dt>
          <dd className="mt-0.5 font-semibold text-[#252925] tabular-nums">
            {maxKw ? `${maxKw} kW` : detail.loading ? "Loading…" : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-[#5C6158]">Tariff</dt>
          <dd className="mt-0.5 font-semibold text-[#252925] tabular-nums">{priceLabel}</dd>
        </div>
      </dl>

      <Link
        href={href}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#A13E22] px-4 text-[14px] font-semibold text-white transition hover:bg-[#88331B] active:bg-[#702814] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <span>View slots</span>
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

type QueryState = {
  demo: "scooter" | "car" | null;
  mode: "near" | "corridor";
  view: "map" | "list";
  place: string;
  connector: Connector | "";
  minPower: number;
  station: number | null;
};

function parseQuery(params: URLSearchParams): QueryState {
  const mode = params.get("mode") === "corridor" ? "corridor" : "near";
  const view = params.get("view") === "list" ? "list" : "map";
  const rawPlace = params.get("place") ?? "";
  const place = Object.hasOwn(PLACES, rawPlace) ? rawPlace : DEFAULT_PLACE;
  const rawConnector = params.get("connector") ?? "";
  const connector = CONNECTORS.includes(rawConnector as Connector)
    ? (rawConnector as Connector)
    : "";
  const rawMinPower = Number(params.get("min_power") ?? "0");
  const minPower = [30, 50, 60].includes(rawMinPower) ? rawMinPower : 0;
  const rawStation = Number(params.get("station") ?? "");
  const station = Number.isInteger(rawStation) && rawStation > 0 ? rawStation : null;
  const demo = params.get("demo");
  return {
    mode,
    view,
    place,
    connector,
    minPower,
    station,
    demo:
      (process.env.NEXT_PUBLIC_DEMO_LOGIN === "true" ||
        (process.env.NODE_ENV === "development" &&
          process.env.NEXT_PUBLIC_DEMO_LOGIN !== "false")) &&
      (demo === "scooter" || demo === "car")
        ? demo
        : null,
  };
}

function serializeQuery(state: QueryState): string {
  const next = new URLSearchParams();
  if (state.demo) next.set("demo", state.demo);
  if (state.mode !== "near") next.set("mode", state.mode);
  if (state.view !== "map") next.set("view", state.view);
  if (state.place !== DEFAULT_PLACE) next.set("place", state.place);
  if (state.connector) next.set("connector", state.connector);
  if (state.minPower > 0) next.set("min_power", String(state.minPower));
  if (state.station) next.set("station", String(state.station));
  return next.toString();
}

function OwnerDashboard() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.toString();
  const [query, setQuery] = useState<QueryState>(() =>
    parseQuery(new URLSearchParams(initialQuery)),
  );
  const [syncedSearch, setSyncedSearch] = useState(initialQuery);
  if (syncedSearch !== initialQuery) {
    setSyncedSearch(initialQuery);
    setQuery(parseQuery(new URLSearchParams(initialQuery)));
  }

  useEffect(() => {
    if (window.location.pathname.replace(/^\/sandbox/, "").replace(/\/$/, "") !== "/owner") return;
    const qs = serializeQuery(query);
    window.history.replaceState(
      null,
      "",
      (location.pathname.startsWith("/sandbox/") ? "/sandbox" : "") +
        appPath(qs ? `/owner?${qs}` : "/owner"),
    );
  }, [query]);

  const { mode, view, place, connector, minPower, station: selectedId } = query;

  const [draft, setDraft] = useState<string>();
  const [precisePlace, setPrecisePlace] = useState<PlaceMatch>();
  const [matches, setMatches] = useState<PlaceMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const lookup = useRef<AbortController | null>(null);
  const [placeError, setPlaceError] = useState<string>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const text = draft ?? precisePlace?.name ?? place;

  useEffect(() => () => lookup.current?.abort(), []);

  function updateQuery(patch: Partial<QueryState>) {
    setQuery((prev) => ({ ...prev, ...patch }));
  }

  const device = useDeviceLocation();
  const detailedOrigin = mode === "near" ? precisePlace : undefined;
  const demoOrigin = query.demo === "car" && mode === "corridor" && !device.location;
  const origin = demoOrigin
    ? NEXON_DEMO_ORIGIN
    : (detailedOrigin ?? { lat: PLACES[place][0], lng: PLACES[place][1], name: place });
  const lat = device.location?.lat ?? origin.lat;
  const lng = device.location?.lng ?? origin.lng;
  const key = `${mode}|${mode === "near" ? `${lat},${lng}` : ""}|${connector}|${minPower}`;
  const { data, error, loading, reload } = useAsync(key, () => {
    const filter = { connector: connector || undefined, min_power_kw: minPower || undefined };
    return unwrap(
      api.GET("/api/v1/stations", {
        params: {
          query:
            mode === "corridor"
              ? { corridor: "pune-mumbai", ...filter }
              : { near: `${lat},${lng}`, radius_km: RADIUS_KM, ...filter },
        },
      }),
    );
  });

  useInterval(() => {
    if (document.visibilityState === "visible") reload();
  }, 30000);

  function resetLookup() {
    lookup.current?.abort();
    setSearching(false);
    setMatches([]);
    setPlaceError(undefined);
  }

  function pickPrecisePlace(match: PlaceMatch) {
    device.clear();
    resetLookup();
    setPrecisePlace(match);
    setDraft(undefined);
    updateQuery({ station: null, view: "map" });
  }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    resetLookup();
    const term = text.trim().replace(/\s+/g, " ");
    const found = findPlace(term);
    if (found) {
      pickQuickPlace(found.name);
      return;
    }
    const landmark = OWNER_LANDMARKS.find((item) => item.name.toLowerCase() === term.toLowerCase());
    if (landmark) {
      pickPrecisePlace(landmark);
      return;
    }
    if (term.length < 3) {
      setPlaceError("Enter at least three characters to search for a place.");
      return;
    }
    const controller = new AbortController();
    lookup.current = controller;
    setSearching(true);
    try {
      const results = await unwrap(
        api.POST("/api/v1/places/search", { body: { query: term }, signal: controller.signal }),
      );
      if (!controller.signal.aborted) {
        setMatches(results);
        if (!results.length) {
          setPlaceError("No matching places. Add a neighbourhood or PIN code and try again.");
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setPlaceError(error instanceof Error ? error.message : "Place search is unavailable.");
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  function pickQuickPlace(name: string) {
    device.clear();
    resetLookup();
    setPrecisePlace(undefined);
    setDraft(undefined);
    updateQuery({ place: name, station: null, view: "map" });
  }

  function resetFilters() {
    updateQuery({ connector: "", minPower: 0 });
  }

  const filterCount = (connector ? 1 : 0) + (minPower > 0 ? 1 : 0);
  const selectedStation = data?.find((s) => s.id === selectedId);
  const returnQuery = serializeQuery(query);
  const demoStation = data?.find(
    (station) => station.short_name === (query.demo === "scooter" ? "Deccan Gymkhana" : "Lonavala"),
  );
  const demoParams = new URLSearchParams({ back: returnQuery });
  if (query.demo) demoParams.set("connector", query.demo === "scooter" ? "LECCS" : "CCS2");

  return (
    <div className="grid min-w-0 gap-4">
      {query.demo && (
        <section
          aria-label="Demo starting point"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-pine px-4 py-3 text-sm text-paper"
        >
          <div>
            <h2 className="font-semibold text-paper">
              {query.demo === "scooter"
                ? "Ather 450X · around Pune"
                : "Tata Nexon.ev · Pune to Panvel"}
            </h2>
            <p className="mt-1 text-xs text-gold">
              {demoOrigin ? NEXON_DEMO_LOCATION : "Check a time or find an alternative."}
            </p>
          </div>
          {demoStation && (
            <Link
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-paper px-4 font-semibold text-pine"
              href={stationHref(demoStation.id, demoParams)}
            >
              Check {demoStation.short_name} slots <ArrowRight size={15} />
            </Link>
          )}
        </section>
      )}
      {device.location && (
        <>
          <span>Device location · accuracy ±{Math.round(device.location.accuracy)} m</span>
          <button type="button" className="underline" onClick={device.clear}>
            Use place search
          </button>
        </>
      )}
      {device.error && <p role="status">{device.error}</p>}
      {/* Compact Search & Filter Bar */}
      <section
        aria-label="Location search"
        className="grid min-w-0 gap-3 rounded-2xl border border-warm-border bg-limestone p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SegmentedControl
              label="Search type"
              size="sm"
              value={mode}
              onChange={(next) => {
                resetLookup();
                updateQuery({ mode: next, station: null });
              }}
              options={[
                ["near", "Nearby"],
                ["corridor", "Pune → Mumbai"],
              ]}
            />
            {mode === "near" && (
              <Button
                type="button"
                variant="ghost"
                className="rounded-full text-burnt"
                loading={device.busy}
                onClick={() => {
                  resetLookup();
                  updateQuery({ mode: "near", view: "map", station: null });
                  device.locate();
                }}
              >
                <LocateFixed size={16} /> Use my location
              </Button>
            )}
            {mode === "near" && (
              <form onSubmit={search} noValidate className="flex w-full min-w-0 gap-2 sm:w-80">
                <div className="min-w-0 flex-1">
                  <label htmlFor="place" className="sr-only">
                    Search for a landmark, street or address
                  </label>
                  <Input
                    id="place"
                    list="places"
                    placeholder="Landmark, street or address"
                    className="h-11 rounded-full bg-paper px-4 text-sm"
                    value={text}
                    aria-invalid={!!placeError}
                    maxLength={160}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      resetLookup();
                      setDraft(e.target.value);
                    }}
                  />
                  <datalist id="places">
                    {[...OWNER_LANDMARKS.map(({ name }) => name), ...Object.keys(PLACES)].map(
                      (name) => (
                        <option key={name} value={name} />
                      ),
                    )}
                  </datalist>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  className="min-h-11 rounded-full px-4"
                  loading={searching}
                >
                  <Search className="size-3.5" aria-hidden />
                  <span>Search</span>
                </Button>
              </form>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
              className="lg:hidden"
            >
              <SlidersHorizontal className="size-3.5 text-[#A13E22]" aria-hidden />
              <span>Filters{filterCount > 0 ? ` (${filterCount})` : ""}</span>
            </Button>
            <SegmentedControl
              label="View"
              size="sm"
              value={view}
              onChange={(next) => updateQuery({ view: next })}
              options={[
                ["map", "Map"],
                ["list", "List"],
              ]}
            />
          </div>
        </div>

        {placeError && (
          <p role="alert" className="text-[13px] font-medium text-[#A62B21]">
            {placeError}
          </p>
        )}

        {mode === "near" && matches.length > 0 && (
          <div className="min-w-0 rounded-lg border border-[#D8D0C0]">
            <p role="status" className="px-3 pt-2 text-sm font-semibold">
              Choose a place to find nearby chargers
            </p>
            <ul className="max-h-56 divide-y divide-[#D8D0C0] overflow-auto">
              {matches.map((match) => (
                <li key={`${match.name}:${match.lat}:${match.lng}`}>
                  <button
                    type="button"
                    onClick={() => pickPrecisePlace(match)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#FAF0E1] focus-visible:bg-[#FAF0E1]"
                  >
                    <MapPin className="size-4 shrink-0 text-[#A13E22]" aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{match.name}</span>
                      {match.address !== match.name && (
                        <span className="block text-xs text-[#5C6158]">{match.address}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="px-3 pb-2 text-xs text-[#5C6158]">Place results © TomTom</p>
          </div>
        )}

        {/* Mobile Collapsible Secondary Filters */}
        {filtersOpen && (
          <div className="grid gap-2 border-t border-[#D8D0C0] pt-2.5 lg:hidden">
            {mode === "near" && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_PLACES.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => pickQuickPlace(name)}
                    className={`min-h-10 shrink-0 rounded-full border px-2.5 text-[13px] font-medium transition ${
                      !precisePlace && !device.location && place === name
                        ? "border-[#A13E22] bg-[#FAF0E1] text-[#A13E22]"
                        : "border-[#D8D0C0] bg-[#F4F0E7] text-[#5C6158] hover:text-[#252925]"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <NativeSelect
                aria-label="Mobile connector filter"
                size="sm"
                className="w-full"
                value={connector}
                onChange={(e) => updateQuery({ connector: e.target.value as Connector | "" })}
              >
                <NativeSelectOption value="">Any connector</NativeSelectOption>
                {CONNECTORS.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {c}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label="Mobile minimum charger power"
                size="sm"
                className="w-full"
                value={minPower}
                onChange={(event) => updateQuery({ minPower: Number(event.target.value) })}
              >
                <NativeSelectOption value={0}>Any power</NativeSelectOption>
                <NativeSelectOption value={30}>30 kW+</NativeSelectOption>
                <NativeSelectOption value={50}>50 kW+</NativeSelectOption>
                <NativeSelectOption value={60}>60 kW+</NativeSelectOption>
              </NativeSelect>
            </div>
            <ResetFiltersButton count={filterCount} onReset={resetFilters} />
          </div>
        )}

        {/* Desktop Connector & Power Filters Close to Map */}
        <div className="hidden flex-wrap items-center justify-between gap-2 border-t border-[#D8D0C0] pt-2.5 lg:flex">
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              aria-label="Connector"
              size="sm"
              className="w-36"
              value={connector}
              onChange={(e) => updateQuery({ connector: e.target.value as Connector | "" })}
            >
              <NativeSelectOption value="">Any connector</NativeSelectOption>
              {CONNECTORS.map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {c}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Minimum charger power"
              size="sm"
              className="w-40"
              value={minPower}
              onChange={(event) => updateQuery({ minPower: Number(event.target.value) })}
            >
              <NativeSelectOption value={0}>Any power</NativeSelectOption>
              <NativeSelectOption value={30}>30 kW or more</NativeSelectOption>
              <NativeSelectOption value={50}>50 kW or more</NativeSelectOption>
              <NativeSelectOption value={60}>60 kW or more</NativeSelectOption>
            </NativeSelect>
            <ResetFiltersButton count={filterCount} onReset={resetFilters} />
          </div>

          {mode === "near" && (
            <div className="flex items-center gap-1.5">
              {QUICK_PLACES.slice(0, 5).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => pickQuickPlace(name)}
                  className={`min-h-10 rounded-full border px-2.5 text-[13px] font-medium transition ${
                    !precisePlace && !device.location && place === name
                      ? "border-[#A13E22] bg-[#FAF0E1] text-[#A13E22]"
                      : "border-[#D8D0C0] bg-[#F4F0E7] text-[#5C6158] hover:text-[#252925]"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {loading && <MapWorkspaceSkeleton label="Finding stations…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <FilteredEmptyState
          message="No stations match. Try a different connector, power, or place."
          onReset={resetFilters}
        />
      )}

      {/* Desktop 2/3 Map + 360–380px Results & Details Rail */}
      {data && view === "map" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <div className="isolate h-[52dvh] min-h-[320px] overflow-hidden rounded-3xl border border-[#D8D0C0] bg-[#FFFCF6] lg:h-[clamp(480px,62dvh,740px)]">
              <StationMap
                stations={data}
                userLocation={device.location}
                searchOrigin={origin}
                originLabel={demoOrigin ? NEXON_DEMO_LOCATION : undefined}
                privateOrigin={!!detailedOrigin}
                selectedId={selectedId}
                onSelect={(id) => updateQuery({ station: id })}
              />
            </div>
          </div>

          <aside className="min-w-0 space-y-3 lg:flex lg:max-h-[clamp(480px,62dvh,740px)] lg:flex-col">
            {selectedStation && (
              <DriverStationPreview
                station={selectedStation}
                connectorFilter={connector}
                returnQuery={returnQuery}
                onClear={() => updateQuery({ station: null })}
              />
            )}
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-1 px-1">
                <h2 className="text-base font-semibold text-pine tabular-nums">
                  {data.length} matching stations
                </h2>
                <span className="text-[12px] text-[#5C6158]">
                  {mode === "near"
                    ? device.location
                      ? `Within ${RADIUS_KM} km of device location`
                      : `Within ${RADIUS_KM} km of ${origin.name}`
                    : "Pune → Mumbai"}
                </span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                <StationList
                  stations={data}
                  connectorFilter={connector}
                  minPowerFilter={minPower}
                  selectedId={selectedId}
                  returnQuery={returnQuery}
                  onSelect={(id) => updateQuery({ station: id })}
                />
              </div>
            </div>
          </aside>
        </div>
      )}

      {data && data.length > 0 && view === "list" && (
        <StationList
          stations={data}
          connectorFilter={connector}
          minPowerFilter={minPower}
          selectedId={selectedId}
          returnQuery={returnQuery}
          onSelect={(id) => updateQuery({ station: id })}
        />
      )}
    </div>
  );
}

export default function OwnerHome() {
  return (
    <Suspense fallback={<MapWorkspaceSkeleton label="Finding stations…" />}>
      <OwnerDashboard />
    </Suspense>
  );
}
