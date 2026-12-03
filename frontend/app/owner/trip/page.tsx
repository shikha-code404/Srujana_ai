"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BatteryCharging, Route } from "lucide-react";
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
    <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
      <form
        onSubmit={submit}
        noValidate
        className="grid gap-4 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-[#252925]">Route &amp; vehicle range</h2>
          <p className="mt-0.5 text-xs text-[#5C6158] tabular-nums">
            Pune → Mumbai expressway. Keeps {RESERVE_PERCENT}% reserve and assumes{" "}
            {AVERAGE_SPEED_KMH} km/h.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Field id="battery" label="Battery now (%)" error={errors.battery}>
            <Input
              id="battery"
              inputMode="numeric"
              className="tabular-nums"
              value={battery}
              aria-invalid={!!errors.battery}
              onChange={(e) => setBattery(e.target.value)}
            />
          </Field>
          <Field id="range" label="Range at 100% (km)" error={errors.range}>
            <Input
              id="range"
              inputMode="numeric"
              className="tabular-nums"
              value={range}
              aria-invalid={!!errors.range}
              onChange={(e) => setRange(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit">
          <Route className="size-4" aria-hidden />
          <span>Plan my stop</span>
        </Button>
      </form>

      <div className="grid gap-4">
        {(stations.loading || (!rules && !rulesError)) && (
          <LoadingState label="Loading stations…" />
        )}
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

        {!plan && !stations.loading && !error && (
          <div className="rounded-xl border border-[#D8D0C0] bg-[#EAE3D3]/60 p-6 text-sm text-[#5C6158]">
            Enter your current battery percentage and full-charge range, then choose{" "}
            <strong className="font-semibold text-[#252925]">Plan my stop</strong> to calculate the
            safest expressway fast-charging station.
          </div>
        )}

        {plan && !plan.stop && (
          <div
            aria-live="polite"
            className="rounded-xl border border-[#E5B2AE] bg-[#FCECEB] p-4 text-sm text-[#252925] tabular-nums"
          >
            You can safely drive about {Math.round(plan.reachableKm)} km, which does not reach the
            first expressway station. Charge near your start first.{" "}
            <Link href="/owner" className="font-semibold text-[#A13E22] underline">
              Find a charger
            </Link>
          </div>
        )}

        {plan?.stop && rules && (
          <section
            aria-live="polite"
            className="grid gap-3 rounded-xl border border-[#A5CEB9] bg-[#E3EFE8]/60 p-4 sm:p-5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#134D32]">
              <BatteryCharging className="size-4" aria-hidden />
              <span>
                Safe range about {Math.round(plan.reachableKm)} km ·{" "}
                {plan.wholeCorridor
                  ? "Every expressway station is within reach"
                  : "Last station you can reach"}
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#252925]">{plan.stop.name}</h2>
            <p className="text-sm text-[#252925] tabular-nums">
              km {plan.stop.corridor_km} from Pune · arrive about{" "}
              <strong>{formatTime(arrival)} IST</strong> if you leave now ·{" "}
              {plan.stop.free_charger_count}/{plan.stop.charger_count} available now
            </p>
            {slot ? (
              <Link
                href={`/owner/stations/${plan.stop.id}?slot=${encodeURIComponent(new Date(slot).toISOString())}`}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#A13E22] px-4 text-sm font-semibold text-white transition hover:bg-[#88331B]"
              >
                <span>Book a slot at {formatTime(slot)}</span>
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <p className="rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] p-3 text-sm text-[#5C6158] tabular-nums">
                Your arrival is more than {rules.max_lead_minutes / 60} hours away. Booking opens
                around {formatTime(arrival - rules.max_lead_minutes * 60_000)} IST.{" "}
                <Link
                  href={`/owner/stations/${plan.stop.id}`}
                  className="font-semibold text-[#A13E22] underline"
                >
                  View station
                </Link>
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
