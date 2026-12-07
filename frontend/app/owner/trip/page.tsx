"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { api, unwrap } from "@/lib/api";
import { useAsync } from "@/hooks/useAsync";
import { PLACES } from "@/lib/places";
import { stationHref } from "@/lib/routes";
import type { components } from "@/lib/api/schema";

type Plan = components["schemas"]["TripOut"];
export default function TripPlanner() {
  const vehicles = useAsync("trip-vehicle", () => unwrap(api.GET("/api/v1/auth/vehicles")));
  const vehicle = vehicles.data?.find((v) => v.active);
  // Two-wheelers are barred from the expressway and need a checked road distance.
  const light = vehicle?.vehicle_class === "2W";
  const [mode, setMode] = useState<"pune" | "intercity">("pune");
  const [origin, setOrigin] = useState("Shivajinagar");
  const [destination, setDestination] = useState("Hinjewadi");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const liveTraffic = plan?.eta_source === "TomTom live traffic";
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <form
        key={vehicle?.id ?? "new"}
        className="grid content-start gap-4 rounded-xl border bg-card p-5"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPlan(null);
          setBusy(true);
          const f = new FormData(event.currentTarget);
          const start = PLACES[origin],
            end = mode === "intercity" ? PLACES.Panvel : PLACES[destination];
          try {
            setPlan(
              await unwrap(
                api.POST("/api/v1/trips", {
                  body: {
                    mode,
                    origin_lat: start[0],
                    origin_lng: start[1],
                    destination_lat: end[0],
                    destination_lng: end[1],
                    battery_percent: Number(f.get("battery")),
                    full_range_km: Number(f.get("range")),
                    // Live traffic replaces this when TomTom answers; an empty field falls back to a default.
                    average_speed_kmh: Number(f.get("speed")) || (mode === "pune" ? 35 : 60),
                    permitted_road_distance_km: f.get("distance")
                      ? Number(f.get("distance"))
                      : null,
                  },
                }),
              ),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 className="text-lg font-semibold">Plan a charging stop</h2>
        <p className="text-sm text-muted-foreground">
          {vehicle
            ? `${vehicle.brand} ${vehicle.model} · ${vehicle.vehicle_class}`
            : "Add your vehicle for compatible stop suggestions."}{" "}
          <Link href="/owner/profile" className="underline">
            My vehicle
          </Link>
        </p>
        <label>
          Journey
          <NativeSelect
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as "pune" | "intercity");
              setPlan(null);
            }}
          >
            <option value="pune">Within Pune region</option>
            <option value="intercity" disabled={light}>
              Pune–Mumbai corridor (4W)
            </option>
          </NativeSelect>
        </label>
        <label>
          Start
          <NativeSelect value={origin} onChange={(e) => setOrigin(e.target.value)}>
            {Object.keys(PLACES).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </NativeSelect>
        </label>
        {mode === "pune" && (
          <label>
            Destination
            <NativeSelect value={destination} onChange={(e) => setDestination(e.target.value)}>
              {Object.keys(PLACES).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </NativeSelect>
          </label>
        )}
        {mode === "intercity" && (
          <p className="text-sm">Destination is Panvel on the Mumbai corridor.</p>
        )}
        <label>
          Battery now (%)
          <Input name="battery" type="number" required min={1} max={100} defaultValue={60} />
        </label>
        <label>
          Current full-charge range (km)
          <Input
            name="range"
            type="number"
            required
            min={1}
            max={1500}
            defaultValue={vehicle?.full_range_km ?? 250}
          />
        </label>
        <label>
          Average speed (km/h{liveTraffic ? ", optional" : ""})
          {liveTraffic && (
            <span className="block text-xs text-muted-foreground">
              Used only if live traffic is unavailable.
            </span>
          )}
          <Input
            key={mode}
            name="speed"
            type="number"
            required={!liveTraffic}
            min={10}
            max={80}
            defaultValue={mode === "pune" ? 35 : 60}
          />
        </label>
        <details open={light}>
          <summary className="cursor-pointer text-sm">Use a checked road distance</summary>
          <p className="my-2 text-xs text-muted-foreground">
            Required for two-wheelers until a permitted-route service is available. Two-wheelers
            cannot use the expressway. Automatic stop ranking requires a routed car journey.
          </p>
          <label>
            Permitted road distance (km)
            <Input name="distance" type="number" min={0.1} max={500} step="any" required={light} />
          </label>
        </details>
        <p className="text-xs text-muted-foreground">
          Automatic routing sends these selected points to OSRM. ETA uses TomTom live traffic when
          available, otherwise your speed assumption, and keeps 15% battery reserve.
        </p>
        <Button type="submit" loading={busy} disabled={vehicles.loading}>
          Plan my stop
        </Button>
      </form>
      <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg border p-4">
            {error}
          </p>
        )}
        {plan ? (
          <>
            <section aria-live="polite" className="border-b pb-5">
              <h2 className="text-2xl font-semibold">
                {plan.road_distance_km} km · about {plan.travel_minutes} minutes
                {plan.traffic_delay_minutes != null && plan.traffic_delay_minutes > 0 && (
                  <span className="ml-2 text-base font-normal text-amber-800">
                    +{plan.traffic_delay_minutes} min traffic
                  </span>
                )}
              </h2>
              <p className="text-sm text-muted-foreground">
                ETA: {plan.eta_source}
                {plan.no_traffic_minutes != null &&
                  ` · ${plan.no_traffic_minutes} min without traffic`}
              </p>
              <p className="my-2">
                {plan.enough_range
                  ? "Within your estimated range with reserve."
                  : "Charging is needed to retain your reserve."}{" "}
                Estimated range with reserve {plan.reachable_km} km.
              </p>
              <p
                className={`my-3 rounded-lg border p-3 text-sm ${plan.journey_feasible ? "bg-green-50 text-green-950" : "bg-amber-50 text-amber-950"}`}
              >
                {plan.planning_message}
              </p>
              {plan.journey_feasible && (
                <p className="text-sm font-semibold">
                  Complete journey about {plan.total_journey_minutes} min · destination battery{" "}
                  {plan.destination_soc}% · planned road distance {plan.planned_road_distance_km} km
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {plan.distance_source} · {plan.assumptions}
              </p>
              {liveTraffic && (
                <p className="text-xs text-muted-foreground">
                  Traffic data ©{" "}
                  <a
                    href="https://www.tomtom.com"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    TomTom
                  </a>
                </p>
              )}
            </section>
            <h2 className="font-semibold">
              {plan.journey_feasible && !plan.enough_range
                ? "Charging itinerary in travel order"
                : "Optional compatible route candidates"}
            </h2>
            <ol className="divide-y">
              {plan.stops.map((stop, index) => (
                <li key={stop.station_id} className="space-y-2 py-4">
                  <h3 className="text-lg">
                    {index + 1}. {stop.name}
                  </h3>
                  <p>
                    ₹{stop.price_per_kwh}/kWh · {stop.detour_km} km detour ·{" "}
                    {stop.charging_minutes == null
                      ? "Charging time needs vehicle capacity and charging limit"
                      : `about ${stop.charging_minutes} min charging to ${stop.departure_soc}% · ${stop.reserved_minutes} min at stop including return buffer`}
                  </p>
                  <p className="text-sm">
                    Arrival battery {stop.arrival_soc}% · leg {stop.distance_from_previous_km} km ·
                    arrive about {stop.arrival_minutes} min after departure
                    {stop.estimated_cost != null && ` · estimated charging ₹${stop.estimated_cost}`}
                  </p>
                  <p className="text-sm">
                    {stop.availability} ?{" "}
                    {stop.predicted_wait_minutes == null
                      ? "Wait unknown"
                      : `Estimated wait at arrival ${stop.predicted_wait_minutes} min`}
                  </p>
                  <p className="text-xs text-muted-foreground">{stop.reason}</p>
                  <Link
                    href={stationHref(stop.station_id)}
                    className="inline-flex min-h-11 items-center font-semibold underline"
                  >
                    View slots
                  </Link>
                </li>
              ))}
            </ol>
            {!plan.stops.length && (
              <p className="text-sm">
                No routed compatible stop could be confirmed.{" "}
                <Link href="/owner" className="underline">
                  Find nearby chargers
                </Link>{" "}
                to review alternatives.
              </p>
            )}
          </>
        ) : (
          <p className="rounded-xl bg-muted p-6 text-sm">
            Plan a Pune journey using your current battery and vehicle range. Review compatible
            stops by availability, detour and tariff.
          </p>
        )}
      </div>
    </div>
  );
}
