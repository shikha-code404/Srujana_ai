"use client";
import { measurement } from "@/lib/format";

import Link from "@/components/WorkspaceLink";
import { useEffect, useRef, useState } from "react";
import Field from "@/components/Field";
import BookingConfirmation from "@/components/owner/BookingCard";
import { ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRules } from "@/hooks/useRules";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap, type BookingResult, type Connector, type StationDetail } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import { formatRange, formatRupees, formatTime } from "@/lib/format";
import { stationHref } from "@/lib/routes";
import { slotStarts } from "@/lib/slots";

type Request = components["schemas"]["ReservationCreate"];
export type WindowAvailability = {
  stationId: number;
  time: string;
  bays: components["schemas"]["BookingQuote"][];
};
const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];

export default function BookingPanel({
  station,
  fallback,
  initialConnector,
  initialSlot,
  initialQuery,
  onBooked,
  onAvailability,
}: {
  station: StationDetail;
  fallback?: Connector[];
  initialConnector: string | null;
  initialSlot: string | null;
  initialQuery: string;
  onBooked: () => void;
  onAvailability: (value: WindowAvailability | null) => void;
}) {
  const { rules, now, error: rulesError, loading, reload } = useRules();
  const connectors = fallback ?? [
    ...new Set(station.chargers.filter((c) => c.compatible !== false).map((c) => c.connector)),
  ];
  const [connector, setConnector] = useState<Connector | "">(
    connectors.find((c) => c === initialConnector) ?? connectors[0] ?? "",
  );
  const [chosen, setChosen] = useState<number | null>(
    initialSlot ? Date.parse(initialSlot) || null : null,
  );
  const initial = new URLSearchParams(initialQuery);
  const [mode, setMode] = useState(
    initial.has("energy_kwh") ? "energy" : initial.has("target_soc") ? "soc" : "duration",
  );
  const [duration, setDuration] = useState(() => {
    const minutes = Number(initial.get("duration_minutes"));
    return DURATIONS.includes(minutes) ? String(minutes) : "30";
  });
  const [energy, setEnergy] = useState(initial.get("energy_kwh") ?? "10");
  const [currentSoc, setCurrentSoc] = useState(initial.get("current_soc") ?? "30");
  const [targetSoc, setTargetSoc] = useState(initial.get("target_soc") ?? "80");
  const [result, setResult] = useState<BookingResult | null>(null);
  const [flagged, setFlagged] = useState<number | null>(null);
  const [attempt, setAttempt] = useState<Request | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const slots = rules ? slotStarts(rules, now) : [];
  const timeChanged = chosen !== null && !slots.includes(chosen);
  const slot = timeChanged ? slots[0] : (chosen ?? slots[0]);
  const slotValid = slots.includes(slot);
  const target =
    mode === "duration"
      ? { duration_minutes: Number(duration) }
      : mode === "energy"
        ? { energy_kwh: Number(energy) }
        : { current_soc: Number(currentSoc), target_soc: Number(targetSoc) };
  const targetValid =
    mode === "duration" ||
    (mode === "energy"
      ? Number(energy) > 0 && Number(energy) <= 200
      : Number(currentSoc) >= 0 &&
        Number(targetSoc) > Number(currentSoc) &&
        Number(targetSoc) <= 100);
  const request: Request | null =
    connector && slotValid && targetValid
      ? {
          station_id: station.id,
          connector,
          slot_start: new Date(slot).toISOString(),
          ...target,
        }
      : null;
  const quotes = useAsync(request ? JSON.stringify(request) : null, () =>
    unwrap(api.POST("/api/v1/reservations/quote", { body: request! })),
  );
  const previousChargers = useRef(station.chargers);
  const reloadQuotes = quotes.reload;
  useEffect(() => {
    if (previousChargers.current !== station.chargers) {
      previousChargers.current = station.chargers;
      reloadQuotes();
    }
  }, [station.chargers, reloadQuotes]);
  const availableBays = quotes.error ? undefined : quotes.data;
  useEffect(() => {
    onAvailability(
      availableBays && !result?.reservation
        ? {
            stationId: station.id,
            time: formatTime(new Date(slot).toISOString()),
            bays: availableBays,
          }
        : null,
    );
  }, [availableBays, onAvailability, result?.reservation, slot, station.id]);
  const quote = quotes.data?.find((q) => q.available) ?? quotes.data?.[0];
  const canBook = quote?.available === true && quote.deposit_amount != null;
  const sameAttempt =
    attempt && JSON.stringify({ ...attempt, charger_id: undefined }) === JSON.stringify(request);
  const unmet = sameAttempt && result?.unmet ? result : null;
  const blocked = request && !!quotes.data && !quotes.error && !canBook;

  async function book(body: Request) {
    setBusy(true);
    setError("");
    try {
      setResult(await unwrap(api.POST("/api/v1/reservations", { body })));
      setAttempt(body);
      onBooked();
      quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function findAlternatives(body: Request) {
    setBusy(true);
    setError("");
    try {
      const found = await unwrap(api.POST("/api/v1/reservations/alternatives", { body }));
      setAttempt(body);
      setResult(found);
      if (!found.unmet) quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading booking times…" />;
  if (rulesError || !rules)
    return <ErrorState message={rulesError ?? "Booking times unavailable"} onRetry={reload} />;
  if (result?.reservation)
    return (
      <div className="grid gap-3">
        <BookingConfirmation reservation={result.reservation} />
        <Button variant="outline" onClick={() => setResult(null)}>
          Book another slot
        </Button>
      </div>
    );
  const alternativeQuery = new URLSearchParams();
  if (attempt) {
    alternativeQuery.set("connector", attempt.connector);
    alternativeQuery.set("slot", attempt.slot_start);
    for (const field of ["energy_kwh", "current_soc", "target_soc", "duration_minutes"] as const) {
      if (attempt[field] != null) alternativeQuery.set(field, String(attempt[field]));
    }
    const back = initial.get("back");
    if (back) alternativeQuery.set("back", back);
  }

  return (
    <section className="grid gap-4 rounded-3xl border bg-paper p-5 sm:p-6">
      <div>
        <h2 className="font-serif text-3xl font-normal">
          {fallback ? "No compatible chargers here. Search nearby" : "Reserve your charging window"}
        </h2>
        <p className="text-xs text-muted-foreground">
          Book {rules.min_lead_minutes}–{rules.max_lead_minutes} min ahead · arrive within{" "}
          {rules.grace_minutes} min of start
        </p>
      </div>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (request && quote && canBook && !busy && !quotes.error) {
            void book({ ...request, charger_id: quote.charger_id });
          }
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field id="connector" label="Connector">
            <NativeSelect
              id="connector"
              className="w-full"
              value={connector}
              onChange={(e) => {
                setConnector(e.target.value as Connector);
                setResult(null);
              }}
            >
              {connectors.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="slot" label="Start time (IST)">
            <NativeSelect
              id="slot"
              className="w-full"
              value={slotValid ? String(slot) : ""}
              onChange={(e) => {
                setChosen(Number(e.target.value));
                setResult(null);
              }}
            >
              {!slotValid && <option value="">Choose a time</option>}
              {slots.map((s) => (
                <option key={s} value={s}>
                  {new Date(s).toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        {availableBays && availableBays.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Bays for selected time" role="group">
            {availableBays.map((bay) => (
              <span
                key={bay.charger_id}
                className={`rounded-full px-3 py-2 text-xs font-semibold ${bay.available ? "bg-avail-soft text-teal-ink" : "bg-demand-soft text-burnt-pressed"}`}
              >
                {bay.charger_code} · {bay.available ? "Available" : "Unavailable"} ·{" "}
                {formatRupees(bay.plan.price_per_kwh)}/kWh
              </span>
            ))}
          </div>
        )}
        {timeChanged && (
          <p role="status" className="text-sm text-muted-foreground">
            The requested start time is outside the booking window. Review the newly selected time.
          </p>
        )}
        <label>
          How much charging do you need?
          <NativeSelect
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setResult(null);
            }}
          >
            <option value="soc">Charge to a battery percentage</option>
            <option value="energy">Add energy (kWh)</option>
            <option value="duration">Reserve a duration</option>
          </NativeSelect>
        </label>
        {mode === "duration" ? (
          <label>
            Reserved duration
            <NativeSelect value={duration} onChange={(e) => setDuration(e.target.value)}>
              {DURATIONS.map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : mode === "energy" ? (
          <label>
            Energy to add (kWh)
            <Input
              type="number"
              required
              min={0.1}
              max={200}
              step="any"
              value={energy}
              onChange={(e) => setEnergy(e.target.value)}
            />
          </label>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Current charge (%)
              <Input
                type="number"
                required
                min={0}
                max={99}
                value={currentSoc}
                onChange={(e) => setCurrentSoc(e.target.value)}
              />
            </label>
            <label>
              Target charge (%)
              <Input
                type="number"
                required
                min={1}
                max={100}
                value={targetSoc}
                onChange={(e) => setTargetSoc(e.target.value)}
              />
            </label>
          </div>
        )}
        {mode !== "duration" && (
          <p className="text-xs text-muted-foreground">
            Time uses battery capacity and confirmed charging limits in{" "}
            <Link className="underline" href="/owner/profile">
              My vehicle
            </Link>
            . Unknown limits require a duration booking.
          </p>
        )}
        {quotes.loading && (
          <p role="status" className="text-sm">
            Calculating your charging quote…
          </p>
        )}
        {quotes.error && (
          <p role="alert" className="text-sm text-destructive">
            {quotes.error}
          </p>
        )}
        {!targetValid && <p role="alert">Enter a valid energy or charge target.</p>}
        {quote && canBook && !unmet && (
          <div
            aria-label="Charging quote"
            className="space-y-2 rounded-2xl bg-limestone p-5 text-sm"
          >
            <p className="font-semibold">
              {quote.charger_code} · {formatRange(quote.slot_start, quote.slot_end)} IST ·{" "}
              {quote.plan.reserved_minutes} min reserved
            </p>
            <p>
              {quote.plan.charging_minutes != null
                ? `About ${quote.plan.charging_minutes} min charging + ${quote.plan.buffer_minutes} min return/unplug buffer, rounded to 15 min.`
                : "Duration booking. Delivered energy depends on your vehicle and charger."}
            </p>
            <p>Tariff {formatRupees(quote.plan.price_per_kwh)}/kWh</p>
            <p>
              Estimated charging cost{" "}
              <strong>
                {quote.plan.estimated_cost == null
                  ? "Metered after charging"
                  : formatRupees(quote.plan.estimated_cost)}
              </strong>
            </p>
            <p>
              Booking deposit{" "}
              <strong>{formatRupees(quote.deposit_amount ?? rules.deposit_amount)}</strong> ·
              applied to the final charging bill. Any unused deposit is returned. Test payment only.
            </p>
            <p className="text-xs text-muted-foreground">{quote.plan.assumptions}</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {canBook && !unmet && (
          <Button
            className="min-h-12 rounded-full"
            type="submit"
            loading={busy}
            disabled={busy || !request || !!quotes.error}
          >
            Confirm booking · {formatRupees(rules.deposit_amount)} (test)
          </Button>
        )}
        {blocked && !unmet && (
          <div className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <p className="font-semibold">
              {quote ? "This charging window is full" : "No compatible bay for this request"}
            </p>
            <p className="text-sm">
              Check nearby stations for your selected time and charging needs.
            </p>
            <Button
              type="button"
              loading={busy}
              disabled={busy}
              onClick={() => void findAlternatives(request)}
            >
              Find next best station
            </Button>
          </div>
        )}
      </form>
      {unmet && (
        <aside
          aria-live="polite"
          className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <p className="font-semibold">
            {unmet.reason === "charger_faulty"
              ? "Compatible chargers are offline or faulty"
              : unmet.reason === "none_compatible"
                ? "No compatible connector here"
                : "This charging window is unavailable"}
          </p>
          <p className="text-sm">No deposit was taken.</p>
          {unmet.alternative ? (
            <>
              <p>
                {unmet.alternative.station_name} has a compatible alternative{" "}
                {measurement(unmet.alternative.distance_km)} km away. Review its tariff and charging
                window before booking.
              </p>
              <Link
                className="inline-flex min-h-11 items-center font-semibold underline"
                href={stationHref(unmet.alternative.station_id, alternativeQuery)}
              >
                Review {unmet.alternative.station_name}
              </Link>
              {unmet.unmet_request_id && (
                <div>
                  {flagged === unmet.unmet_request_id ? (
                    "Distance feedback recorded."
                  ) : (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        const request_id = unmet.unmet_request_id!;
                        setBusy(true);
                        setError("");
                        try {
                          await unwrap(
                            api.POST("/api/v1/reservations/unmet/{request_id}/distance", {
                              params: { path: { request_id } },
                            }),
                          );
                          setFlagged(request_id);
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Too far for me
                    </Button>
                  )}
                </div>
              )}
            </>
          ) : (
            <p>No compatible alternative was found for this charging window. Try another time.</p>
          )}
        </aside>
      )}
    </section>
  );
}
