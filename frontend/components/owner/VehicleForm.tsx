"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import CataloguePicker, {
  VehicleTypes,
  type VehicleClass,
} from "@/components/owner/CataloguePicker";
import SetupFrame from "@/components/owner/SetupFrame";
import ChargingFields from "@/components/owner/ChargingFields";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";

type VehicleInput = components["schemas"]["VehicleInput"];
type Vehicle = components["schemas"]["VehicleOut"];
type Model = Pick<VehicleInput, "brand" | "model" | "variant">;

export default function VehicleForm({
  vehicle,
  onComplete,
}: {
  vehicle?: Vehicle;
  onComplete?: () => void;
}) {
  const [type, setType] = useState<VehicleClass | undefined>(vehicle?.vehicle_class);
  const [choice, setChoice] = useState(vehicle ? (vehicle.catalogue_id ?? "manual") : "");
  const [review, setReview] = useState<Model | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const catalogue = useAsync("vehicle-catalogue", () =>
    unwrap(api.GET("/api/v1/auth/vehicle-catalogue")),
  );
  const entries = (catalogue.data?.vehicles ?? [])
    .filter((v) => v.vehicle_class === type)
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model));
  const initial =
    vehicle && vehicle.vehicle_class === type && (vehicle.catalogue_id ?? "manual") === choice
      ? vehicle
      : undefined;
  const edition = entries.find((v) => v.id === choice);
  const manual = choice === "manual";
  const selected = edition ?? initial;
  const choosing = !!onComplete && !review;
  const summary = review ?? (manual ? undefined : selected);

  function switchStep(next: Model | null) {
    setReview(next);
    setStatus("");
    window.scrollTo(0, 0);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!type || !choice || (!manual && !selected) || busy) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const number = (key: string) => (field(key) ? Number(field(key)) : null);
    const brand = manual ? field("brand") : selected?.brand;
    const model = manual ? field("model") : selected?.model;
    const variant = manual ? field("variant") : (selected?.variant ?? "");
    if (!brand || !model) {
      setStatus("Enter a manufacturer and model.");
      return;
    }
    if (choosing) {
      switchStep({ brand, model, variant });
      return;
    }
    const connectors = form.getAll("connectors") as VehicleInput["connectors"];
    if (!connectors.length) {
      setStatus("Select at least one charging connector for your vehicle.");
      return;
    }
    if (!!field("battery_health_pct") !== !!field("health_measured_on")) {
      setStatus("Enter both the battery health reading and the date it was measured.");
      return;
    }
    const body: VehicleInput = {
      catalogue_id: manual ? null : choice,
      vehicle_class: type,
      brand,
      model,
      variant,
      model_year: Number(field("model_year")),
      connectors,
      full_range_km: Number(field("full_range_km")),
      battery_kwh: number("battery_kwh"),
      odometer_km: number("odometer_km"),
      battery_health_pct: number("battery_health_pct"),
      health_measured_on: field("health_measured_on") || null,
      max_ac_kw: number("max_ac_kw"),
      max_dc_kw: number("max_dc_kw"),
    };
    setBusy(true);
    setStatus("");
    try {
      await unwrap(api.POST("/api/v1/auth/vehicles", { body }));
      if (onComplete) {
        window.scrollTo(0, 0);
        onComplete();
        return;
      }
      setStatus("Vehicle saved. Charger search and bookings will use this profile.");
    } catch (error) {
      setStatus((error as Error).message);
    }
    setBusy(false);
  }

  const form = (
    <form
      onSubmit={submit}
      onChange={() => setStatus("")}
      className="grid max-w-3xl min-w-0 gap-5 text-sm [&_label]:min-w-0"
    >
      <div hidden={!!review}>
        <div className="grid min-w-0 gap-5">
          <VehicleTypes
            value={type}
            onChange={(next) => {
              setType(next);
              setChoice("");
            }}
          />
          {type &&
            (manual ? (
              <div key={type} className="grid gap-3">
                <label>
                  Manufacturer
                  <Input name="brand" defaultValue={initial?.brand} required maxLength={80} />
                </label>
                <label>
                  Model
                  <Input name="model" defaultValue={initial?.model} required maxLength={80} />
                </label>
                <label>
                  Variant (optional)
                  <Input name="variant" defaultValue={initial?.variant} maxLength={80} />
                </label>
                <button
                  type="button"
                  className="justify-self-start font-semibold text-burnt hover:underline"
                  onClick={() => setChoice("")}
                >
                  Browse the catalogue
                </button>
              </div>
            ) : onComplete && edition ? null : catalogue.loading ? (
              <p role="status">Loading vehicles…</p>
            ) : catalogue.error || !entries.length ? (
              <div className="grid gap-2">
                <p role="status">
                  Vehicle catalogue unavailable. You can still enter your details.
                </p>
                <Button type="button" variant="outline" onClick={catalogue.reload}>
                  Try again
                </Button>
                <Button type="button" variant="outline" onClick={() => setChoice("manual")}>
                  Enter vehicle manually
                </Button>
              </div>
            ) : (
              <CataloguePicker
                key={type}
                value={choice}
                entries={entries}
                onPick={(entry) => setChoice(entry.id)}
                onManual={() => setChoice("manual")}
              />
            ))}
        </div>
      </div>

      {type && (manual || selected) && (
        <div key={type + choice} className="grid min-w-0 gap-4">
          {summary && (
            <div
              className="flex items-start gap-3 rounded-xl bg-pine p-4 text-paper"
              aria-live="polite"
            >
              <PlugZap aria-hidden className="mt-1 size-5 shrink-0 text-[#E6BE94]" />
              <div className="min-w-0 wrap-anywhere">
                <p className="text-base font-semibold">
                  {summary.brand} {summary.model}
                </p>
                <p className="text-sm text-[#C2CDC7]">{summary.variant}</p>
              </div>
              {choosing && (
                <button
                  type="button"
                  className="ml-auto shrink-0 py-1 font-semibold underline underline-offset-4"
                  onClick={() => setChoice("")}
                >
                  Change
                </button>
              )}
            </div>
          )}
          <label hidden={!!review} className="font-semibold">
            Year of manufacture
            <Input
              name="model_year"
              type="number"
              inputMode="numeric"
              min={1990}
              max={new Date().getFullYear()}
              defaultValue={initial?.model_year}
              required
            />
          </label>
          {/* Keep entered readings when going back. A different model remounts the fields. */}
          <fieldset hidden={choosing} disabled={choosing} className="min-w-0">
            <ChargingFields
              type={type}
              vehicle={initial}
              edition={edition}
              catalogue={catalogue.data}
            />
          </fieldset>
        </div>
      )}
      {status && (
        <p role="status" className="font-medium">
          {status}
        </p>
      )}
      {(!onComplete || type) && (
        <div className="flex gap-3">
          {review && (
            <Button
              type="button"
              disabled={busy}
              variant="outline"
              onClick={() => switchStep(null)}
            >
              <ArrowLeft aria-hidden /> Back
            </Button>
          )}
          <Button
            className="flex-1"
            type="submit"
            size="lg"
            loading={busy}
            disabled={!choice || (!manual && !selected)}
          >
            {choosing ? (
              <>
                Continue <ArrowRight aria-hidden />
              </>
            ) : onComplete ? (
              "Finish setup"
            ) : (
              "Save vehicle"
            )}
          </Button>
        </div>
      )}
    </form>
  );
  if (!onComplete) return form;
  return (
    <SetupFrame
      step={review ? 3 : 2}
      title={review ? "Check charging details" : "What do you drive?"}
      description={
        review
          ? "Confirm the plugs your EV accepts and its current range."
          : choice
            ? "Check your vehicle and enter its year of manufacture."
            : "Choose a vehicle type to find your model."
      }
    >
      {form}
    </SetupFrame>
  );
}
