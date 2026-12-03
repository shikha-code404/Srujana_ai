"use client";

import Link from "next/link";
import { useState } from "react";
import Field from "@/components/Field";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useRules } from "@/hooks/useRules";
import { api, unwrap } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { slotStarts } from "@/lib/slots";
import { AVERAGE_SPEED_KMH, planTrip, RESERVE_PERCENT } from "@/lib/trip";

const MIN_RANGE = 50;
const MAX_RANGE = 800;

export default function TripPlanner() {
  const stations = useAsync("corridor", () =>
    unwrap(api.GET("/api/v1/stations", { params: { query: { corridor: "pune-mumbai" } } })),
  );
  const { rules, now, error: rulesError, reload: reloadRules } = useRules();
  const [battery, setBattery] = useState("60");
  const [range, setRange] = useState("250");
  const [errors, setErrors] = useState<{ battery?: string; range?: string }>({});
  const [inputs, setInputs] = useState<{ battery: number; range: number } | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const b = Number(battery);
    const r = Number(range);
    const found: typeof errors = {};
    if (!battery.trim() || !(b >= 1 && b <= 100)) found.battery = "Enter 1 to 100";
    if (!range.trim() || !(r >= MIN_RANGE && r <= MAX_RANGE)) {
      found.range = `Enter ${MIN_RANGE} to ${MAX_RANGE} km`;
    }
    setErrors(found);
    setInputs(Object.keys(found).length ? null : { battery: b, range: r });
  }

  const error = stations.error ?? rulesError;
  const plan =
    inputs && stations.data ? planTrip(stations.data, inputs.battery, inputs.range) : null;
  const arrival = plan ? now + plan.minutesToStop * 60_000 : 0;
  const slot = plan && rules ? slotStarts(rules, now).find((s) => s >= arrival) : undefined;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl">Trip planner</h1>
        <p className="text-sm text-muted-foreground">
          Pune → Mumbai expressway. Keeps {RESERVE_PERCENT}% of the battery in reserve and assumes{" "}
          {AVERAGE_SPEED_KMH} km/h.
        </p>
      </div>
      <form onSubmit={submit} noValidate className="grid gap-3 rounded-xl border p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field id="battery" label="Battery now (%)" error={errors.battery}>
            <Input
              id="battery"
              inputMode="numeric"
              className="h-11"
              value={battery}
              aria-invalid={!!errors.battery}
              onChange={(e) => setBattery(e.target.value)}
            />
          </Field>
          <Field id="range" label="Range at 100% (km)" error={errors.range}>
            <Input
              id="range"
              inputMode="numeric"
              className="h-11"
              value={range}
              aria-invalid={!!errors.range}
              onChange={(e) => setRange(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" className="h-11">
          Plan my stop
        </Button>
      </form>

      {(stations.loading || (!rules && !rulesError)) && <LoadingState label="Loading stations…" />}
      {error && (
        <ErrorState
          message={error}
          onRetry={() => {
            stations.reload();
            reloadRules();
          }}
        />
      )}
      {stations.data?.length === 0 && <EmptyState>No expressway stations yet.</EmptyState>}

      {plan && !plan.stop && (
        <div aria-live="polite" className="rounded-xl border-2 border-danger p-4 text-sm">
          You can safely drive about {Math.round(plan.reachableKm)} km, which does not reach the
          first expressway station. Charge near your start first.{" "}
          <Link href="/owner" className="underline">
            Find a charger
          </Link>
        </div>
      )}
      {plan?.stop && rules && (
        <section aria-live="polite" className="grid gap-2 rounded-xl border-2 border-mint p-4">
          <p className="text-sm text-muted-foreground">
            Safe range about {Math.round(plan.reachableKm)} km.{" "}
            {plan.wholeCorridor
              ? "Every expressway station is within reach; this is the furthest."
              : "Last station you can reach:"}
          </p>
          <h2 className="text-xl">{plan.stop.name}</h2>
          <p className="text-sm">
            km {plan.stop.corridor_km} from Pune · arrive about{" "}
            <strong>{formatTime(arrival)}</strong> if you leave now · {plan.stop.free_charger_count}
            /{plan.stop.charger_count} chargers free now
          </p>
          {slot ? (
            <Link
              href={`/owner/stations/${plan.stop.id}?slot=${encodeURIComponent(new Date(slot).toISOString())}`}
              className="rounded-lg bg-foreground px-4 py-3 text-center text-sm font-medium text-background"
            >
              Book a slot at {formatTime(slot)}
            </Link>
          ) : (
            <p className="rounded-lg bg-muted p-3 text-sm">
              Your arrival is more than {rules.max_lead_minutes / 60} hours away. Booking opens
              around {formatTime(arrival - rules.max_lead_minutes * 60_000)}.{" "}
              <Link href={`/owner/stations/${plan.stop.id}`} className="underline">
                View station
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
