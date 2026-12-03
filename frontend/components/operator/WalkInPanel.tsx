"use client";

import { useState } from "react";
import { Clock, Play, UserPlus, UserX } from "lucide-react";
import Field from "@/components/Field";
import { EmptyState } from "@/components/States";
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
  const nowMs = Date.parse(data.now);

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
    <section className="grid content-start gap-3.5 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[#D8D0C0] pb-3">
        <div>
          <h2 className="text-lg font-bold text-[#252925]">Walk-in queue</h2>
          <p className="text-xs text-[#5C6158]">
            Checks if session finishes before the next reservation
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
        <div className="grid grid-cols-2 gap-2.5">
          <Field id="energy" label="Energy needed (kWh)" error={errors.energy}>
            <Input
              id="energy"
              inputMode="decimal"
              className="h-9 tabular-nums"
              value={energy}
              aria-invalid={!!errors.energy}
              onChange={(e) => setEnergy(e.target.value)}
            />
          </Field>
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
        <Button type="submit" size="sm" loading={busy} disabled={busy}>
          <UserPlus className="size-4" aria-hidden />
          <span>Record arrival</span>
        </Button>
      </form>

      {data.walk_in_arrivals.length === 0 ? (
        <EmptyState>No drivers waiting in the walk-in queue.</EmptyState>
      ) : (
        <ul aria-label="Waiting walk-ins" className="grid gap-2.5">
          {data.walk_in_arrivals.map((arrival) => {
            const waitMin = Math.max(
              0,
              Math.round((nowMs - Date.parse(arrival.arrived_at)) / 60_000),
            );
            const compatibleChargers = data.chargers.filter(
              (c) => c.connector === arrival.connector && c.status === "available",
            );
            return (
              <li
                key={arrival.id}
                className="grid gap-2 rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] p-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[#252925] tabular-nums">
                    Walk-in #{arrival.id} · {arrival.connector} · {arrival.energy_kwh} kWh
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E6BE94] bg-[#FAF0E1] px-2 py-0.5 text-xs font-semibold text-[#8F3F08] tabular-nums">
                    <Clock className="size-3" aria-hidden />
                    {waitMin} min wait
                  </span>
                </div>
                <p className="text-xs text-[#5C6158] tabular-nums">
                  Arrived {formatTime(arrival.arrived_at)} IST ·{" "}
                  {compatibleChargers.length > 0
                    ? `${compatibleChargers.length} compatible available (${compatibleChargers.map((c) => c.code).join(", ")})`
                    : `No ${arrival.connector} charger available right now`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    loading={busy && resultArrival === arrival.id}
                    disabled={busy}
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
          {result.rejected.length > 0 && (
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
    </section>
  );
}
