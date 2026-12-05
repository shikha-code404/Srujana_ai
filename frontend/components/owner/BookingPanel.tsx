"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import Field from "@/components/Field";
import BookingConfirmation from "@/components/owner/BookingCard";
import { ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useRules } from "@/hooks/useRules";
import { api, unwrap, type BookingResult, type Connector, type StationDetail } from "@/lib/api";
import { formatRange, formatRupees, formatTime } from "@/lib/format";
import { slotStarts } from "@/lib/slots";

type Attempt = { result: BookingResult; connector: Connector; slot: number };

export default function BookingPanel({
  station,
  initialConnector,
  initialSlot,
  onBooked,
}: {
  station: StationDetail;
  initialConnector: string | null;
  initialSlot: string | null;
  onBooked: () => void;
}) {
  const { rules, now, error: rulesError, loading, reload } = useRules();
  const connectors = [
    ...new Set(station.chargers.filter((c) => c.compatible !== false).map((c) => c.connector)),
  ];
  const [connector, setConnector] = useState<string>(
    connectors.find((c) => c === initialConnector) ?? connectors[0] ?? "",
  );
  const [chosen, setChosen] = useState<number | null>(
    initialSlot ? Date.parse(initialSlot) || null : null,
  );
  const [errors, setErrors] = useState<{ connector?: string; slot?: string; form?: string }>({});
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <LoadingState label="Loading booking times…" />;
  if (rulesError || !rules) {
    return <ErrorState message={rulesError ?? "Booking times unavailable"} onRetry={reload} />;
  }

  const slots = slotStarts(rules, now);
  const slot = chosen ?? slots[0];
  const slotValid = slots.includes(slot);
  const matchedChargers = station.chargers.filter(
    (c) => c.connector === connector && c.compatible !== false,
  );
  const minPrice = matchedChargers.length
    ? Math.min(...matchedChargers.map((c) => c.price_per_kwh))
    : null;

  async function book(stationId: number, wanted: Connector, start: number) {
    setBusy(true);
    setErrors({});
    try {
      const result = await unwrap(
        api.POST("/api/v1/reservations", {
          body: {
            station_id: stationId,
            connector: wanted,
            slot_start: new Date(start).toISOString(),
          },
        }),
      );
      setAttempt({ result, connector: wanted, slot: start });
      onBooked();
    } catch (error) {
      setErrors({ form: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!connectors.includes(connector as Connector)) found.connector = "Choose a connector";
    if (!slotValid) found.slot = "That time can no longer be booked. Choose another.";
    setErrors(found);
    if (Object.keys(found).length === 0) void book(station.id, connector as Connector, slot);
  }

  const reservation = attempt?.result.reservation;
  if (reservation) {
    return (
      <div className="grid gap-3">
        <BookingConfirmation reservation={reservation} tariffPerKwh={minPrice} />
        <Button variant="outline" className="min-h-11" onClick={() => setAttempt(null)}>
          Book another slot
        </Button>
      </div>
    );
  }

  const alternative = attempt?.result.alternative;
  return (
    <section className="grid gap-4 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5">
      {/* Refusal + Suggested Alternative First */}
      {attempt?.result.unmet && (
        <div
          aria-live="polite"
          className="grid gap-3 rounded-xl border border-[#E5B2AE] bg-[#FCECEB] p-4"
        >
          <div className="flex items-start gap-2.5 text-[#A62B21]">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <h3 className="text-base font-bold text-[#252925]">
                No slot here: logged as unmet demand
              </h3>
              <p className="mt-0.5 text-sm text-[#252925] tabular-nums">
                No {attempt.connector} charger is available at {formatTime(attempt.slot)} IST. The
                operator and planner can now see this demand signal.
              </p>
            </div>
          </div>

          {alternative ? (
            <div className="grid gap-2.5 rounded-xl border border-[#A5CEB9] bg-[#FFFCF6] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#134D32]">
                Suggested corridor alternative
              </p>
              <p className="text-sm text-[#252925] tabular-nums">
                <strong>{alternative.station_name}</strong> has charger{" "}
                <strong>{alternative.charger_code}</strong> ({alternative.power_kw} kW) available,{" "}
                <strong>{alternative.distance_km} km</strong> away.
              </p>
              <Button
                className="h-auto min-h-11 gap-2 py-2.5 whitespace-normal"
                loading={busy}
                disabled={busy}
                onClick={() => book(alternative.station_id, attempt.connector, attempt.slot)}
              >
                <span>
                  Book {alternative.station_name} for{" "}
                  {formatRange(
                    new Date(attempt.slot).toISOString(),
                    new Date(attempt.slot + rules.slot_minutes * 60_000).toISOString(),
                  )}
                </span>
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </Button>
            </div>
          ) : (
            <p className="text-sm text-[#252925]">
              No other station has an available charger then. Try another time below.
            </p>
          )}
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold text-[#252925]">
          Book a {rules.slot_minutes}-minute slot
        </h2>
        <p className="text-xs text-[#5C6158] tabular-nums">
          Book {rules.min_lead_minutes} min to {rules.max_lead_minutes / 60} hours ahead · Arrive
          within {rules.grace_minutes} min of start
        </p>
      </div>

      <form onSubmit={submit} noValidate className="grid gap-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field id="connector" label="Connector" error={errors.connector}>
            <NativeSelect
              id="connector"
              className="w-full"
              value={connector}
              aria-invalid={!!errors.connector}
              onChange={(e) => {
                setConnector(e.target.value);
                setAttempt(null);
              }}
            >
              {connectors.map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {c}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="slot" label="Start time" error={errors.slot}>
            <NativeSelect
              id="slot"
              className="w-full"
              value={slotValid ? String(slot) : ""}
              aria-invalid={!!errors.slot}
              onChange={(e) => {
                setChosen(Number(e.target.value));
                setAttempt(null);
              }}
            >
              {!slotValid && <NativeSelectOption value="">Choose a time</NativeSelectOption>}
              {slots.map((s) => (
                <NativeSelectOption key={s} value={String(s)}>
                  {formatTime(s)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>

        {/* Review Summary Before Confirmation: Connector, Slot IST, Tariff & Deposit Together */}
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/85 p-3.5 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-[#5C6158]">Connector</dt>
            <dd className="mt-0.5 font-semibold text-[#252925]">{connector || "Unavailable"}</dd>
          </div>
          <div>
            <dt className="text-[#5C6158]">Slot (IST)</dt>
            <dd className="mt-0.5 font-semibold text-[#252925] tabular-nums">
              {slotValid
                ? `${formatTime(slot)} – ${formatTime(slot + rules.slot_minutes * 60_000)} IST`
                : "Select time"}
            </dd>
          </div>
          <div>
            <dt className="text-[#5C6158]">Tariff</dt>
            <dd className="mt-0.5 font-semibold text-[#252925] tabular-nums">
              {minPrice !== null ? `${formatRupees(minPrice)}/kWh` : "Unavailable"}
            </dd>
          </div>
          <div>
            <dt className="text-[#5C6158]">Test deposit</dt>
            <dd className="mt-0.5 font-semibold text-[#252925] tabular-nums">
              {formatRupees(rules.deposit_amount)} (test)
            </dd>
          </div>
        </dl>

        {errors.form && (
          <p role="alert" className="rounded-lg bg-[#FCECEB] px-3 py-2 text-sm text-[#A62B21]">
            {errors.form}
          </p>
        )}

        <Button type="submit" loading={busy} disabled={busy || connectors.length === 0}>
          Confirm booking · {formatRupees(rules.deposit_amount)} (test)
        </Button>
      </form>
    </section>
  );
}
