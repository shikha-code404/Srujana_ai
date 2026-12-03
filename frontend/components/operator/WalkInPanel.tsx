"use client";

import { useState } from "react";
import Field from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, unwrap, type Connector, type Dashboard, type WalkInResult } from "@/lib/api";
import { formatTime } from "@/lib/format";

const MAX_KWH = 200;
const OPERATOR_STATION = "/api/v1/operator/stations/{station_id}";

export default function WalkInPanel({ data, onChange }: { data: Dashboard; onChange: () => void }) {
  const connectors = [...new Set(data.chargers.map((c) => c.connector))];
  const [energy, setEnergy] = useState("20");
  const [connector, setConnector] = useState<string>(connectors[0] ?? "");
  const [errors, setErrors] = useState<{ energy?: string; connector?: string; form?: string }>({});
  const [result, setResult] = useState<WalkInResult | null>(null);
  const [resultArrival, setResultArrival] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const stationPath = { station_id: data.station_id };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const kwh = Number(energy);
    const found: typeof errors = {};
    if (!energy.trim() || !(kwh > 0 && kwh <= MAX_KWH)) {
      found.energy = `Enter energy between 0 and ${MAX_KWH} kWh`;
    }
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
          body: { energy_kwh: kwh, connector: connector as Connector },
        }),
      );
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
    <section className="grid content-start gap-3 rounded-xl border p-4">
      <h2 className="text-lg">Walk-in</h2>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field id="energy" label="Energy needed (kWh)" error={errors.energy}>
            <Input
              id="energy"
              inputMode="decimal"
              className="h-10"
              value={energy}
              aria-invalid={!!errors.energy}
              onChange={(e) => setEnergy(e.target.value)}
            />
          </Field>
          <Field id="walkin-connector" label="Connector" error={errors.connector}>
            <NativeSelect
              id="walkin-connector"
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
        <Button type="submit" className="h-10" disabled={busy}>
          Record arrival
        </Button>
      </form>
      <ul aria-label="Waiting walk-ins" className="grid gap-2">
        {data.walk_in_arrivals.map((arrival) => (
          <li key={arrival.id} className="grid gap-2 rounded-lg border p-3 text-sm">
            <p>
              Walk-in #{arrival.id} · {arrival.connector} · {arrival.energy_kwh} kWh
            </p>
            <p className="text-muted-foreground">Arrived {formatTime(arrival.arrived_at)}</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => updateArrival(arrival.id, "start")}>
                Start walk-in
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => updateArrival(arrival.id, "dismiss")}
              >
                Left queue
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      )}
      {result && (
        <div
          aria-live="polite"
          className={`rounded-lg border-2 p-3 text-sm ${result.accepted ? "border-mint bg-mint/30" : "border-danger"}`}
        >
          {result.accepted ? (
            <p>
              <strong>Accepted</strong> walk-in #{resultArrival} on charger {result.charger_code}.
              Expected to finish at {result.predicted_end && formatTime(result.predicted_end)}{" "}
              (about {result.predicted_minutes} min).
            </p>
          ) : (
            <p>
              <strong>Refused for now.</strong> Walk-in #{resultArrival} is still in the queue.
            </p>
          )}
          {result.rejected.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {result.rejected.map((r) => (
                <li key={r.charger_id}>
                  {r.charger_code}: {r.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
