"use client";

import { useState } from "react";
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
  const connectors = [...new Set(station.chargers.map((c) => c.connector))];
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
        <BookingConfirmation reservation={reservation} />
        <Button variant="outline" className="h-11" onClick={() => setAttempt(null)}>
          Book another slot
        </Button>
      </div>
    );
  }

  const alternative = attempt?.result.alternative;
  return (
    <section className="grid gap-3 rounded-xl border p-4">
      <h2 className="text-lg">Book a {rules.slot_minutes}-minute slot</h2>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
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
        <p className="text-sm text-muted-foreground">
          Slots open {rules.min_lead_minutes} minutes to {rules.max_lead_minutes / 60} hours ahead.
          Refundable test deposit: <strong>{formatRupees(rules.deposit_amount)}</strong>. Arrive
          within {rules.grace_minutes} minutes of the start.
        </p>
        {errors.form && (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        )}
        <Button type="submit" disabled={busy || connectors.length === 0} className="h-11">
          {busy ? "Booking…" : `Confirm and pay ${formatRupees(rules.deposit_amount)} (test)`}
        </Button>
      </form>

      {attempt?.result.unmet && (
        <div aria-live="polite" className="grid gap-2 rounded-xl border-2 border-danger p-4">
          <h3 className="text-base">No slot here: logged as unmet demand</h3>
          <p className="text-sm">
            No {attempt.connector} charger is free at {formatTime(attempt.slot)}. The operator can
            now see this request.
          </p>
          {alternative ? (
            <>
              <p className="text-sm">
                <strong>{alternative.station_name}</strong> has charger {alternative.charger_code} (
                {alternative.power_kw} kW) free, {alternative.distance_km} km away.
              </p>
              <Button
                className="h-auto min-h-11 py-2 whitespace-normal"
                disabled={busy}
                onClick={() => book(alternative.station_id, attempt.connector, attempt.slot)}
              >
                Book {alternative.station_name} for{" "}
                {formatRange(
                  new Date(attempt.slot).toISOString(),
                  new Date(attempt.slot + rules.slot_minutes * 60_000).toISOString(),
                )}
              </Button>
            </>
          ) : (
            <p className="text-sm">No other station has a free charger then. Try another time.</p>
          )}
        </div>
      )}
    </section>
  );
}
