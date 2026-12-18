"use client";
import { quantity } from "@/lib/format";

import { useState } from "react";
import { Clock, Play, UserPlus, UserX } from "lucide-react";
import Field from "@/components/Field";
import { EmptyState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, unwrap, type Connector, type Dashboard, type WalkInResult } from "@/lib/api";
import { formatDay, formatTime, formatRupees } from "@/lib/format";
import { useAsync } from "@/hooks/useAsync";
import { searchable, type Edition } from "@/components/owner/CataloguePicker";

const MAX_KWH = 200;
const OPERATOR_STATION = "/api/v1/operator/stations/{station_id}";

export function readyBays(data: Dashboard) {
  const now = Date.parse(data.now);
  return data.chargers.filter(
    (c) =>
      c.status === "available" &&
      !c.bay_occupied_since &&
      !c.bay_release_required &&
      !c.sessions.some((s) => s.open) &&
      !c.reservations.some(
        (r) => r.status !== "completed" && Date.parse(r.start) <= now && now < Date.parse(r.end),
      ),
  );
}

type Fit = { ready: boolean; message: string };

function supports(bay: Dashboard["chargers"][number], model?: Edition) {
  if (!model) return true;
  if (!model.connectors.includes(bay.connector)) return false;
  if (!["LECCS", "Type 6", "Proprietary"].includes(bay.connector)) return true;
  return (
    !!bay.supported_brands?.some((brand) => brand.toLowerCase() === model.brand.toLowerCase()) &&
    (!bay.supported_models?.length ||
      bay.supported_models.some((name) => name.toLowerCase() === model.model.toLowerCase()))
  );
}
function estimate(
  data: Dashboard,
  connector: string,
  kwh: number,
  duration?: number | null,
  model?: Edition,
): Fit {
  const wait = (message: string) => ({ ready: false, message });
  if (
    !connector ||
    (duration != null
      ? !Number.isInteger(duration) || duration < 1 || duration > 480
      : !(kwh > 0 && kwh <= MAX_KWH))
  )
    return wait("");
  const now = Date.parse(data.now);
  const time = (ts: number) =>
    (formatDay(ts) === formatDay(now) ? "" : formatDay(ts) + " · ") + formatTime(ts);
  const compatible = data.chargers.filter((c) => c.connector === connector && supports(c, model));
  const options = compatible
    .filter(
      (c) =>
        !["offline", "faulty", "occupied", "charging"].includes(c.status) &&
        !c.bay_occupied_since &&
        !c.bay_release_required &&
        !c.sessions.some((s) => s.open) &&
        c.power_kw > 0,
    )
    .sort((a, b) => b.power_kw - a.power_kw || (a.code < b.code ? -1 : 1));
  let limit = 0;
  for (const bay of options) {
    const rate =
      bay.charger_type === "AC" && model?.max_ac_kw
        ? Math.min(bay.power_kw, model.max_ac_kw)
        : bay.power_kw;
    const minutes =
      duration ??
      Math.max(1, Math.ceil(Number(((kwh / rate) * 60 * data.walkin_time_factor).toFixed(6))));
    const finish = now + minutes * 60000;
    const next = bay.next_reservation_at ? Date.parse(bay.next_reservation_at) : null;
    if (next !== null && finish + data.walkin_buffer_minutes * 60000 > next) {
      limit = Math.max(limit, next - data.walkin_buffer_minutes * 60000);
      continue;
    }
    return {
      ready: true,
      message:
        bay.code +
        " · " +
        minutes +
        " min · estimated finish " +
        time(finish) +
        " IST." +
        (next !== null ? " Next booking " + time(next) + "." : ""),
    };
  }
  if (limit > now)
    return wait(
      "Not enough time. Charging must finish by " +
        time(limit) +
        " IST to protect the next booking.",
    );
  if (options.length)
    return wait("Reserved for advance bookings. Check again after the bay is released.");
  if (compatible.some((c) => c.bay_release_required))
    return wait("Waiting for confirmed bay clearance.");
  return wait("No free " + connector + " bay. Keep the driver in the queue.");
}

function queuePlan(data: Dashboard, vehicles: Edition[]) {
  const first = new Map<string, number>();
  return data.walk_in_arrivals.map((arrival) => {
    const fit = estimate(
      data,
      arrival.connector,
      arrival.energy_kwh ?? 0,
      arrival.duration_minutes,
      vehicles.find((v) => v.id === arrival.vehicle_id),
    );
    const ahead = first.get(arrival.connector);
    if (fit.ready && ahead === undefined) first.set(arrival.connector, arrival.id);
    return {
      arrival,
      ready: fit.ready && ahead === undefined,
      message:
        fit.ready && ahead !== undefined
          ? "Waiting for walk-in #" + ahead + " to be processed."
          : fit.message,
    };
  });
}

export default function WalkInPanel({ data, onChange }: { data: Dashboard; onChange: () => void }) {
  const catalogue = useAsync("vehicle-catalogue", () =>
    unwrap(api.GET("/api/v1/auth/vehicle-catalogue")),
  );
  const vehicles = catalogue.data?.vehicles ?? [];
  const [vehicle, setVehicle] = useState<Edition>();
  const [query, setQuery] = useState("");
  const [percent, setPercent] = useState(false);
  const [duration, setDuration] = useState("30");
  const [from, setFrom] = useState("20");
  const [to, setTo] = useState("80");
  const connectors = [
    ...new Set(data.chargers.filter((c) => supports(c, vehicle)).map((c) => c.connector)),
  ];
  const terms = query.trim().split(/\s+/).map(searchable);
  const matches = vehicles
    .filter((v) => terms.every((t) => searchable(v.brand + v.model + v.variant).includes(t)))
    .slice(0, 6);
  const minutes = percent ? null : Number(duration);
  const validSoc =
    from !== "" &&
    to !== "" &&
    Number.isInteger(+from) &&
    Number.isInteger(+to) &&
    +from >= 0 &&
    +to <= 100 &&
    +to > +from;
  const kwh =
    validSoc && vehicle?.battery_kwh
      ? Number(((vehicle.battery_kwh * (+to - +from)) / 100).toFixed(3))
      : 0;
  const [connector, setConnector] = useState<string>(connectors[0] ?? "");
  const [errors, setErrors] = useState<{ energy?: string; connector?: string; form?: string }>({});
  const [result, setResult] = useState<WalkInResult | null>(null);
  const [resultArrival, setResultArrival] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const stationPath = { station_id: data.station_id };
  const nowMs = Date.parse(data.now);
  const queue = queuePlan(data, vehicles);
  const preview = estimate(data, connector, kwh, minutes, vehicle);
  const earlier = queue.find((q) => q.ready && q.arrival.connector === connector);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (query.trim() && !vehicle) found.form = "Select a model from the search results.";
    if (percent && !vehicle?.battery_kwh) found.form = "Select a model with a known battery size.";
    else if (percent && !validSoc)
      found.energy = "Enter whole percentages from 0 to 100 with a higher target.";
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 480))
      found.energy = "Enter 1 to 480 minutes.";
    if (!connectors.includes(connector as Connector)) found.connector = "Choose a connector";
    setErrors(found);
    setResult(null);
    setResultArrival(null);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      await unwrap(
        api.POST(`${OPERATOR_STATION}/walk-in-arrivals`, {
          params: { path: stationPath },
          body: {
            vehicle_id: vehicle?.id,
            connector: connector as Connector,
            ...(percent
              ? { current_soc: +from, target_soc: +to }
              : { duration_minutes: Number(duration) }),
          },
        }),
      );
      setVehicle(undefined);
      setQuery("");
      setPercent(false);
      setDuration("30");
      setFrom("20");
      setTo("80");
      setConnector(data.chargers[0]?.connector ?? "");
      onChange();
    } catch (error) {
      setErrors({ form: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function updateArrival(arrivalId: number, action: "start" | "dismiss") {
    setBusy(true);
    setErrors({});
    setResult(null);
    setResultArrival(arrivalId);
    const params = { path: { ...stationPath, arrival_id: arrivalId } };
    try {
      if (action === "start") {
        setResult(
          await unwrap(
            api.POST(`${OPERATOR_STATION}/walk-in-arrivals/{arrival_id}/start`, { params }),
          ),
        );
      } else {
        await unwrap(
          api.POST(`${OPERATOR_STATION}/walk-in-arrivals/{arrival_id}/dismiss`, { params }),
        );
      }
      onChange();
    } catch (error) {
      setErrors({ form: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid content-start gap-3.5 rounded-3xl border border-warm-border bg-paper p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[#D8D0C0] pb-3">
        <div>
          <h2 className="font-serif text-3xl font-normal text-pine">Walk-in queue</h2>
          <p className="text-xs text-[#5C6158]">
            Each booking gets a {data.walkin_buffer_minutes} min buffer. Joining the queue does not
            hold a bay.
          </p>
        </div>
        <span className="rounded-full border border-[#D8D0C0] bg-[#EAE3D3] px-2.5 py-0.5 text-xs font-semibold text-[#252925] tabular-nums">
          {data.walk_in_arrivals.length} waiting
        </span>
      </div>

      <form
        onSubmit={submit}
        noValidate
        className="grid gap-3 rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/65 p-3"
      >
        <Field id="walk-model" label="Vehicle model">
          <Input
            id="walk-model"
            type="search"
            placeholder="Search Tata Nexon EV"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVehicle(undefined);
              setErrors({});
              if (!connector) setConnector(data.chargers[0]?.connector ?? "");
            }}
          />
        </Field>
        {query.trim() && !vehicle && (
          <div className="grid max-h-48 overflow-y-auto rounded-lg bg-paper text-sm">
            {matches.map((v) => (
              <button
                key={v.id}
                type="button"
                className="border-b border-warm-border p-2 text-left hover:bg-limestone"
                onClick={() => {
                  setVehicle(v);
                  setQuery(
                    v.brand + " " + v.model + (v.battery_kwh ? " · " + v.battery_kwh + " kWh" : ""),
                  );
                  setConnector(data.chargers.find((c) => supports(c, v))?.connector ?? "");
                  setErrors({});
                }}
              >
                {v.brand} {v.model} · {v.variant.split(",")[0]}
              </button>
            ))}
            {!matches.length && (
              <p className="p-2">
                {catalogue.loading
                  ? "Searching…"
                  : catalogue.error
                    ? "Catalogue unavailable. Clear search to use duration."
                    : "No match. Try a shorter model name."}
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-warm-border bg-paper p-1">
          {["Duration", "Battery %"].map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={percent === !!i}
              className={
                "rounded-lg py-2 text-sm font-semibold " +
                (percent === !!i ? "bg-pine text-paper" : "text-pine")
              }
              onClick={() => {
                setPercent(!!i);
                setErrors({});
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {percent && (
          <div className="grid grid-cols-2 gap-2">
            <Field id="walk-current" label="Current %">
              <Input
                id="walk-current"
                type="number"
                min={0}
                max={99}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field id="walk-target" label="Target %">
              <Input
                id="walk-target"
                type="number"
                min={1}
                max={100}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
            <p className="col-span-2 text-xs text-muted-ink">
              {!vehicle?.battery_kwh
                ? "Pick a model with a known battery size."
                : validSoc
                  ? kwh + " kWh requested · simulated charging rates."
                  : "Target must exceed current charge."}
            </p>
          </div>
        )}
        {errors.energy && (
          <p role="alert" className="text-sm text-burnt">
            {errors.energy}
          </p>
        )}
        <div className={percent ? "grid" : "grid grid-cols-2 items-end gap-2.5"}>
          {!percent && (
            <Field id="walk-duration" label="Minutes">
              <Input
                id="walk-duration"
                type="number"
                min={1}
                max={480}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </Field>
          )}
          <Field id="walkin-connector" label="Connector" error={errors.connector}>
            <NativeSelect
              id="walkin-connector"
              size="sm"
              className="w-full"
              value={connector}
              onChange={(e) => setConnector(e.target.value)}
            >
              {connectors.map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {c}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>
        {!connectors.length && (
          <p role="alert" className="text-sm text-burnt">
            No compatible bay here.
          </p>
        )}
        <p aria-live="polite" className="text-sm text-pine">
          {preview.message && (
            <>
              <strong>{preview.ready && !earlier ? "Fits now" : "Queue only"}</strong>
              <br />
              {preview.ready && earlier
                ? "Walk-in #" + earlier.arrival.id + " has priority."
                : preview.message}
            </>
          )}
        </p>
        <Button
          type="submit"
          size="sm"
          loading={busy && resultArrival === null}
          disabled={busy || !connectors.length}
        >
          <UserPlus className="size-4" aria-hidden />
          <span>Record arrival</span>
        </Button>
      </form>

      {data.walk_in_arrivals.length === 0 ? (
        <EmptyState>No drivers waiting in the walk-in queue.</EmptyState>
      ) : (
        <div className="grid gap-2">
          <p className="text-xs text-muted-ink">
            Oldest fitting request first per connector. We recheck each bay at start.
          </p>
          <ul aria-label="Waiting walk-ins" className="grid gap-2.5">
            {queue.map(({ arrival, ready, message }, index) => {
              const waitMin = Math.max(
                0,
                Math.round((nowMs - Date.parse(arrival.arrived_at)) / 60_000),
              );
              return (
                <li
                  key={arrival.id}
                  className="grid gap-2 rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#252925] tabular-nums">
                      {index + 1}. Walk-in #{arrival.id}
                      <br />
                      {arrival.vehicle_model && (
                        <>
                          {arrival.vehicle_model}
                          <br />
                        </>
                      )}
                      {arrival.connector} ·{" "}
                      {arrival.duration_minutes
                        ? arrival.duration_minutes + " min"
                        : (arrival.target_soc != null
                            ? arrival.current_soc + "% → " + arrival.target_soc + "% · "
                            : "") +
                          arrival.energy_kwh +
                          " kWh"}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E6BE94] bg-[#FAF0E1] px-2 py-0.5 text-xs font-semibold text-[#8F3F08] tabular-nums">
                      <Clock className="size-3" aria-hidden />
                      {waitMin} min wait
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6158] tabular-nums">
                    Arrived {formatTime(arrival.arrived_at)} IST
                  </p>
                  <p
                    className={
                      "rounded-xl p-2.5 text-sm " +
                      (ready ? "bg-avail-soft text-teal-ink" : "bg-limestone text-pine")
                    }
                  >
                    <strong>{ready ? "Ready to start" : "Waiting"}</strong>
                    <br />
                    {message}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      loading={busy && resultArrival === arrival.id}
                      disabled={busy || !ready}
                      onClick={() => updateArrival(arrival.id, "start")}
                    >
                      <Play className="size-3.5" aria-hidden />
                      <span>Start walk-in</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => updateArrival(arrival.id, "dismiss")}
                    >
                      <UserX className="size-3.5" aria-hidden />
                      <span>Left queue</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {errors.form && (
        <p role="alert" className="rounded-lg bg-[#FCECEB] px-3 py-2 text-sm text-[#A62B21]">
          {errors.form}
        </p>
      )}

      {result && (
        <div
          aria-live="polite"
          className={`rounded-xl border p-3.5 text-sm tabular-nums ${
            result.accepted
              ? "border-[#A5CEB9] bg-[#E3EFE8]/75 text-[#252925]"
              : "border-[#E5B2AE] bg-[#FCECEB] text-[#252925]"
          }`}
        >
          {result.accepted ? (
            <p>
              <strong>Accepted</strong> walk-in #{resultArrival} on charger {result.charger_code}.
              Expected to finish at {result.predicted_end && formatTime(result.predicted_end)} IST
              (about {result.predicted_minutes} min).
            </p>
          ) : (
            <p>
              <strong>Refused for now.</strong> Walk-in #{resultArrival} stays in the queue:
            </p>
          )}
          {!result.accepted && result.rejected.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-[#5C6158]">
              {result.rejected.map((r) => (
                <li key={r.charger_id}>
                  <strong className="text-[#252925]">{r.charger_code}:</strong> {r.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <details className="border-t border-warm-border pt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-pine">
          Walk-in activity ({data.walk_in_activity.length})
        </summary>
        {!data.walk_in_activity.length && (
          <p className="mt-2 text-muted-ink">Sessions appear here when charging starts.</p>
        )}
        <ol className="mt-2 grid max-h-96 gap-2 overflow-y-auto" aria-label="Walk-in activity">
          {data.walk_in_activity.map((a) => (
            <li key={a.id} className="rounded-xl bg-limestone p-3">
              <strong>{a.vehicle_model ?? "Model not recorded"}</strong>
              <p>
                Bay {a.bay} · {a.connector} ·{" "}
                {a.duration_minutes
                  ? a.duration_minutes + " min"
                  : a.target_soc != null
                    ? a.current_soc + "% → " + a.target_soc + "%"
                    : a.energy_kwh + " kWh"}
              </p>
              <p className="text-xs text-muted-ink">
                {formatDay(a.started_at)} · {formatTime(a.started_at)} –{" "}
                {a.ended_at ? formatTime(a.ended_at) : "Charging"} IST
              </p>
              <p className="mt-1 font-semibold">
                {quantity(a.delivered_kwh)} kWh · {formatRupees(a.amount)}{" "}
                {a.ended_at ? "billed" : "so far"}
              </p>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
