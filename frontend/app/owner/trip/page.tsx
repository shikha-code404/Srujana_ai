"use client";
import { measurement, quantity } from "@/lib/format";
import { DestinationAdvice } from "@/components/Advice";

import dynamic from "next/dynamic";
import Link from "@/components/WorkspaceLink";
import { useState } from "react";
import { ArrowUpDown, MapPin, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import TripPlace, { place, type Point } from "@/components/owner/TripPlace";
import { api, ApiError, unwrap } from "@/lib/api";
import { useAsync } from "@/hooks/useAsync";
import { stationHref } from "@/lib/routes";
import { formatDay, formatTime, formatRupees } from "@/lib/format";
import type { components } from "@/lib/api/schema";

const TripMap = dynamic(() => import("@/components/owner/TripMap"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse bg-muted sm:h-96" />,
});
type Plan = components["schemas"]["TripOut"];
type Request = components["schemas"]["TripInput"];
type Endpoint = { text: string; point?: Point };
const local = (text: string): Endpoint => ({ text, point: place(text) });
const routes = [
  ["Shivajinagar", "Mumbai"],
  ["Hinjewadi", "Panvel"],
  ["Pune Station", "Lonavala"],
];
const duration = (n: number) =>
  n < 60 ? n + " min" : Math.floor(n / 60) + " h " + (n % 60) + " min";
const arrival = (plan: Plan, minutes: number) => Date.parse(plan.depart_at) + minutes * 60000;
const chargerAvailability = {
  expected_free: "Expected free",
  wait_expected: "Wait expected",
  unconfirmed: "Availability unconfirmed",
  out_of_service: "Out of service",
};

export default function TripPlanner() {
  const vehicles = useAsync("trip-vehicle", () => unwrap(api.GET("/api/v1/auth/vehicles")));
  const vehicle = vehicles.data?.find((v) => v.active);
  const light = vehicle?.vehicle_class === "2W";
  const [mode, setMode] = useState<"pune" | "intercity">("pune");
  const [start, setStart] = useState(local("Shivajinagar"));
  const [end, setEnd] = useState(local("Hinjewadi"));
  const [pin, setPin] = useState("");
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [routingFailed, setRoutingFailed] = useState(false);
  const [result, setResult] = useState<{ plan: Plan; request: Request } | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [alternatives, setAlternatives] = useState(false);
  const plan = result?.plan;
  const required = plan?.journey_feasible && !plan.enough_range;
  const stops =
    plan && !plan.enough_range ? (alternatives ? plan.recommendations : plan.stops) : [];
  const nearby = plan?.destination_chargers ?? [];
  const remaining = result
    ? (result.request.full_range_km * result.request.battery_percent) / 100 -
      result.plan.road_distance_km
    : -1;
  const simulated = plan?.distance_source === "sandbox";
  const eta =
    plan?.total_journey_minutes != null ? arrival(plan, plan.total_journey_minutes) : null;
  function reset() {
    setError("");
    setResult(null);
    setActive(null);
    setAlternatives(false);
    setPin("");
  }
  async function run(request: Request) {
    setBusy(true);
    setError("");
    setPin("");
    try {
      const data = await unwrap(api.POST("/api/v1/trips", { body: request }));
      setResult({ plan: data, request });
      if (!request.permitted_road_distance_km) setRoutingFailed(false);
      setAlternatives(false);
      setActive(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 503 && !request.permitted_road_distance_km) {
        setRoutingFailed(true);
      }
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reset();
    if (!start.point || !end.point) {
      setError("Select a matching address, enter coordinates or drop a map pin for both places.");
      return;
    }
    const f = new FormData(event.currentTarget);
    const departure = later ? new Date(String(f.get("departure")) + ":00+05:30") : null;
    if (departure && !(departure.getTime() > Date.now())) {
      setError("Choose a future departure in IST or leave now.");
      return;
    }
    void run({
      mode,
      origin_lat: start.point.lat,
      origin_lng: start.point.lng,
      destination_lat: end.point.lat,
      destination_lng: end.point.lng,
      battery_percent: Number(f.get("battery")),
      full_range_km: Number(f.get("range")),
      permitted_road_distance_km: f.get("distance") ? Number(f.get("distance")) : null,
      depart_at: departure?.toISOString() ?? null,
    });
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(340px,0.85fr)_minmax(0,1.65fr)]">
      <form
        key={vehicle?.id ?? "new"}
        onSubmit={submit}
        onChange={reset}
        className="min-w-0 rounded-3xl border border-warm-border bg-limestone p-4 sm:p-6 [&_input]:bg-paper [&_select]:bg-paper"
      >
        <fieldset disabled={busy || vehicles.loading} className="grid min-w-0 gap-4 text-sm">
          <div>
            <h2 className="font-serif text-3xl font-normal">Where are you going?</h2>
            <p className="mt-1 text-muted-ink">
              {vehicle
                ? vehicle.brand + " " + vehicle.model
                : "Add a vehicle for compatible stops."}{" "}
              <Link href="/owner/profile" className="underline">
                My vehicle
              </Link>
            </p>
          </div>
          <label className="font-semibold">
            Journey
            <NativeSelect
              className="mt-1 w-full"
              value={mode}
              onChange={(e) => {
                const inter = e.target.value === "intercity";
                setMode(inter ? "intercity" : "pune");
                if (inter && end.text === "Hinjewadi") setEnd(local("Mumbai"));
                if (!inter && end.text === "Mumbai") setEnd(local("Hinjewadi"));
              }}
            >
              <option value="pune">Within Pune region</option>
              <option value="intercity" disabled={light}>
                Pune–Mumbai corridor (4W)
              </option>
            </NativeSelect>
          </label>
          {mode === "intercity" && (
            <div className="flex flex-wrap gap-1.5">
              {routes.map(([from, to]) => (
                <button
                  key={to}
                  type="button"
                  className="rounded-lg border bg-limestone px-2 py-1.5 text-xs hover:border-burnt"
                  onClick={() => {
                    reset();
                    setStart(local(from));
                    setEnd(local(to));
                  }}
                >
                  {from} → {to}
                </button>
              ))}
            </div>
          )}
          <div className="relative grid gap-3">
            <TripPlace
              label="Start"
              text={start.text}
              point={start.point}
              onChange={(text, point) => {
                reset();
                setStart({ text, point });
              }}
            />
            <button
              type="button"
              aria-label="Swap start and destination"
              onClick={() => {
                reset();
                setStart(end);
                setEnd(start);
              }}
              className="absolute right-0 top-[68px] z-10 flex min-h-9 items-center gap-1 rounded-full px-2 text-xs font-semibold text-burnt hover:bg-sand"
            >
              <ArrowUpDown size={13} />
              Swap
            </button>
            <TripPlace
              label="Destination"
              text={end.text}
              point={end.point}
              onChange={(text, point) => {
                reset();
                setEnd({ text, point });
              }}
            />
          </div>
          <div>
            <label className="font-semibold">
              Departure (IST)
              <NativeSelect
                className="mt-1 w-full"
                value={later ? "later" : "now"}
                onChange={(e) => setLater(e.target.value === "later")}
              >
                <option value="now">Leave now</option>
                <option value="later">Schedule departure</option>
              </NativeSelect>
            </label>
            {later && (
              <Input
                type="datetime-local"
                className="mt-2"
                name="departure"
                aria-label="Departure date and time (IST)"
                required
              />
            )}
          </div>
          <div className="border-t border-warm-border pt-4">
            <label className="flex items-center justify-between gap-3 font-semibold">
              Battery now (%)
              <Input
                type="number"
                className="w-24"
                name="battery"
                required
                min={1}
                max={100}
                defaultValue={60}
              />
            </label>
          </div>
          <label className="flex items-center justify-between gap-3 font-semibold">
            Full range (km)
            <Input
              className="w-24"
              name="range"
              type="number"
              required
              min={1}
              max={1500}
              step="any"
              defaultValue={vehicle?.full_range_km ?? 250}
            />
          </label>
          {(light || routingFailed) && (
            <details key={mode} open>
              <summary className="cursor-pointer font-medium">Use a checked road distance</summary>
              <p className="my-2 text-xs text-muted-ink">
                {light
                  ? "Use a permitted road route for your vehicle. Automatic routing is for cars."
                  : "Automatic routing is unavailable. Leave this blank to try again."}{" "}
                A checked distance gives a time and range estimate only.
              </p>
              <label>
                Permitted road distance (km)
                <Input
                  name="distance"
                  type="number"
                  min={0.1}
                  max={500}
                  step="any"
                  required={light}
                />
              </label>
            </details>
          )}
          <p className="text-xs text-muted-ink">
            {typeof window !== "undefined" && location.pathname.startsWith("/sandbox/")
              ? "Simulated trip. Distances are estimated from your selected points, without live traffic."
              : "TomTom uses your selected places for routing and traffic. OSRM supplies road distances for charging stops and a route estimate when live traffic is unavailable."}
          </p>
          <Button className="min-h-12 w-full rounded-full" type="submit" loading={busy}>
            <Route />
            Plan trip
          </Button>
        </fieldset>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-fault-soft p-3 text-sm text-danger">
            {error}
          </p>
        )}
      </form>
      <div className="grid min-w-0 gap-4">
        {plan && (
          <section aria-live="polite" className="rounded-3xl bg-pine p-5 text-paper sm:p-6">
            <h2 className="font-serif text-3xl font-normal leading-tight text-inherit">
              {plan.enough_range && plan.destination_soc != null
                ? `Destination reachable with ${measurement(plan.destination_soc)}% battery on arrival`
                : plan.journey_feasible && plan.destination_soc != null
                  ? `Arrive with ${measurement(plan.destination_soc)}% battery after charging`
                  : "A complete route is unconfirmed"}
            </h2>
            <p className="mt-2 text-sm text-[#C2CDC7]">
              {plan.enough_range
                ? "You can keep your 15% reserve without a charging stop."
                : plan.planning_message}
            </p>
            {!plan.enough_range && remaining >= 0 && result && (
              <p className="mt-2 text-sm text-gold">
                Direct drive · {duration(plan.travel_minutes)} ·{" "}
                {((100 * remaining) / result.request.full_range_km).toFixed(2)}% on arrival, below
                the 15% reserve.
                {required && " The total below includes a charging stop."}
              </p>
            )}
            <div className="mt-4 flex flex-wrap justify-between gap-4 border-t border-white/20 pt-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-gold">
                  Leave · {formatDay(plan.depart_at)}
                </p>
                <strong className="font-serif text-3xl font-normal tabular-nums">
                  {formatTime(plan.depart_at)}
                </strong>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-gold">
                  {measurement(plan.planned_road_distance_km ?? plan.road_distance_km)} km ·{" "}
                  {eta ? "Total" : "Driving only"}
                </p>
                <strong className="font-serif text-3xl font-normal tabular-nums">
                  {duration(plan.total_journey_minutes ?? plan.travel_minutes)}
                </strong>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-gold">
                  Arrival · {eta ? formatDay(eta) : "IST"}
                </p>
                <strong className="font-serif text-3xl font-normal tabular-nums">
                  {eta ? formatTime(eta) : "Unconfirmed"}
                </strong>
              </div>
            </div>
            <p className="mt-3 text-sm text-[#C2CDC7]">
              {plan.eta_source === "TomTom live traffic"
                ? `${required ? "Direct route uses TomTom traffic" : "TomTom traffic estimate"}${plan.traffic_delay_minutes != null ? ` · ${plan.traffic_delay_minutes} min delay` : ""}`
                : `${plan.eta_source} · live traffic unavailable`}
            </p>
            <details className="mt-2 text-xs text-[#C2CDC7]">
              <summary className="cursor-pointer">How we estimated this trip</summary>
              <p className="mt-2">
                {plan.distance_source} · {plan.assumptions}
              </p>
            </details>
          </section>
        )}
        {plan && (plan.enough_range || remaining >= 0 || nearby.length > 0) && (
          <section aria-label="Chargers near destination" className="grid gap-3">
            {result && (
              <DestinationAdvice
                plan={plan}
                range={result.request.full_range_km}
                battery={result.request.battery_percent}
              />
            )}
            <h2 className="text-lg font-semibold">Chargers near destination</h2>
            {nearby.length ? (
              <>
                <p className="text-sm text-muted-ink">
                  {vehicle
                    ? "Nearby compatible pilot chargers."
                    : "Nearby pilot chargers for cars. Add your vehicle to check compatibility."}{" "}
                  Ranked by distance from your destination. Availability assumes a direct drive.
                </p>
                <ol className="grid gap-3 sm:grid-cols-2">
                  {nearby.map((charger, index) => (
                    <li
                      key={charger.station_id}
                      className={`min-w-0 rounded-2xl border bg-paper p-4 ${active === charger.station_id ? "border-avail ring-1 ring-avail" : "border-warm-border"}`}
                    >
                      <p className="text-xs font-semibold text-teal-ink">
                        C{index + 1} · {measurement(charger.distance_km)} km{" "}
                        {simulated ? "estimated" : "by road"} ·{" "}
                        {chargerAvailability[charger.availability]}
                      </p>
                      <button
                        type="button"
                        className="mt-1 min-h-8 text-left font-semibold hover:underline"
                        onClick={() => setActive(charger.station_id)}
                      >
                        {charger.name}
                      </button>
                      <p className="text-sm text-muted-ink">
                        {charger.connector} · {quantity(charger.power_kw)} kW
                      </p>
                      {result &&
                        remaining - charger.distance_km < result.request.full_range_km * 0.15 && (
                          <p className="mt-1 text-sm font-medium text-burnt">
                            {remaining < charger.distance_km
                              ? "Charge en route to reach this bay."
                              : "Driving on to this bay would leave less than 15% without a stop."}
                          </p>
                        )}
                      <Link
                        href={stationHref(charger.station_id)}
                        className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-burnt hover:underline"
                      >
                        {charger.availability === "out_of_service"
                          ? "View station"
                          : "Check available slots"}
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="rounded-xl border border-warm-border bg-paper p-4 text-sm text-muted-ink">
                {plan.destination_chargers == null
                  ? "Availability near the destination could not be checked for this estimate."
                  : "No compatible operating charger was found near this destination."}{" "}
                <Link href="/owner" className="font-semibold text-burnt underline">
                  Find chargers
                </Link>
              </p>
            )}
          </section>
        )}
        <section className="overflow-hidden rounded-3xl border border-warm-border bg-paper">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <h2 className="font-semibold">
              {pin ? "Tap the map to set " + pin.toLowerCase() : "Route map"}
            </h2>
            <div className="flex gap-2">
              {["Start", "Destination"].map((label, i) => (
                <Button
                  key={label}
                  size="sm"
                  className="min-h-10 rounded-full"
                  type="button"
                  disabled={busy}
                  variant={pin === label ? "secondary" : "outline"}
                  aria-pressed={pin === label}
                  onClick={() => setPin(pin === label ? "" : label)}
                >
                  <MapPin />
                  {i ? "B" : "A"} · {label}
                </Button>
              ))}
            </div>
          </div>
          <TripMap
            start={start.point}
            end={end.point}
            pin={pin}
            pick={(point) => {
              (pin === "Start" ? setStart : setEnd)({ text: point.name, point });
              reset();
            }}
            active={active}
            select={setActive}
            route={plan?.route ?? []}
            stops={stops}
            destinationChargers={nearby}
          />
          <div className="p-4 text-sm text-muted-ink">
            {!plan ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[start, end].map((endpoint, i) => (
                  <div key={i} className="flex min-w-0 items-center gap-3">
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-full font-semibold text-paper ${i ? "bg-plum" : "bg-pine"}`}
                    >
                      {i ? "B" : "A"}
                    </span>
                    <span className="break-words font-semibold text-pine">
                      {endpoint.text || (i ? "Choose destination" : "Choose start")}
                    </span>
                  </div>
                ))}
                <p className="text-xs sm:col-span-2">
                  Coverage includes Pune and locations within 20 km of the Pune–Mumbai corridor.
                  Select A or B to move a pin.
                </p>
              </div>
            ) : result?.request.permitted_road_distance_km ? (
              <p>Checked-distance estimate · Road geometry unavailable.</p>
            ) : (
              <div className="grid gap-2">
                <p className="flex items-center gap-2 font-semibold text-pine">
                  {plan.route?.length ? (
                    <span aria-hidden className="h-1 w-6 rounded-full bg-teal-ink" />
                  ) : null}
                  {simulated
                    ? "Simulated route · straight lines between stops"
                    : required
                      ? "Route via charging stops"
                      : result?.request.route_index != null
                        ? "Selected route"
                        : plan.route_recommendation === "least_delay"
                          ? "Recommended route · least traffic delay within range"
                          : plan.enough_range
                            ? "Recommended route within range"
                            : "Route preview · charging itinerary unconfirmed"}
                </p>
                {!plan.route?.length && <p>Road geometry is temporarily unavailable.</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {plan.route_options.map((route, i) => (
                    <Button
                      key={i}
                      size="sm"
                      disabled={busy}
                      variant={i === plan.selected_route_index ? "secondary" : "outline"}
                      aria-pressed={i === plan.selected_route_index}
                      onClick={() => {
                        if (result) void run({ ...result.request, route_index: i });
                      }}
                      className="h-auto min-h-9 whitespace-normal text-left"
                    >
                      Route {i + 1} · {measurement(route.distance_km)} km ·{" "}
                      {duration(route.travel_minutes)}
                      {route.traffic_delay_minutes != null &&
                        ` · ${route.traffic_delay_minutes} min delay`}
                      {!route.enough_range && " · needs charging"}
                    </Button>
                  ))}
                  {result?.request.route_index != null && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void run({ ...result.request, route_index: null })}
                    >
                      Recommend a route
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
        {busy && (
          <p role="status" className="text-sm">
            Checking road distances, traffic and charger schedules…
          </p>
        )}
        {plan && !plan.enough_range && !result?.request.permitted_road_distance_km && (
          <section className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">
                {required && !alternatives
                  ? "Charging stops in travel order"
                  : "Top charging options"}
              </h2>
              {required && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAlternatives(!alternatives);
                    setActive(null);
                  }}
                >
                  {alternatives ? "Show itinerary" : "Compare first stops"}
                </Button>
              )}
            </div>
            {(!required || alternatives) && (
              <p className="text-sm text-muted-ink">
                Up to three reachable first stops ranked by expected wait, detour and price. Each is
                a separate option.
              </p>
            )}
            {!stops.length && (
              <p className="rounded-lg border p-4 text-sm">
                No compatible stops found along this route within your remaining range.{" "}
                <Link href="/owner" className="underline">
                  Find nearby chargers
                </Link>
              </p>
            )}
            {stops.map((s, i) => {
              const time = new Date(s.arrival_at);
              return (
                <article
                  key={s.charger_id}
                  className={`rounded-2xl border bg-paper p-5 ${active === s.station_id ? "border-avail ring-1 ring-avail" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button
                      className="flex items-center gap-2 text-left font-semibold hover:underline"
                      onClick={() => setActive(s.station_id)}
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-burnt text-sm text-white">
                        {i + 1}
                      </span>
                      {s.name}
                    </button>
                    <span className="font-semibold text-teal-ink">
                      {formatDay(time)} · {formatTime(time)} IST
                    </span>
                  </div>
                  <p className="mt-2 text-sm">
                    {measurement(s.arrival_soc)}% at arrival · {measurement(s.detour_km)} km detour
                    · {formatRupees(s.price_per_kwh)}/kWh
                  </p>
                  <p className="mt-1 text-sm text-muted-ink">
                    {s.predicted_wait_minutes == null
                      ? "Wait unknown"
                      : s.predicted_wait_minutes
                        ? "Expected wait " + duration(s.predicted_wait_minutes)
                        : "No wait expected"}{" "}
                    ·{" "}
                    {s.reserved_minutes
                      ? duration(s.reserved_minutes) + " at stop to " + s.departure_soc + "%"
                      : "Charging time needs confirmed vehicle limits"}{" "}
                    {s.estimated_cost != null && " · " + formatRupees(s.estimated_cost)}
                  </p>
                  <Link
                    href={stationHref(s.station_id)}
                    className="mt-4 inline-flex min-h-11 items-center rounded-full bg-burnt px-5 text-sm font-semibold text-white hover:bg-burnt-hover"
                  >
                    Check available slots
                  </Link>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
