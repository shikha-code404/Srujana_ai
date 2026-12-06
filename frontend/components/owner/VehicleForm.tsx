"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { components } from "@/lib/api/schema";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";

type VehicleInput = components["schemas"]["VehicleInput"];
type Vehicle = components["schemas"]["VehicleOut"];
const connectors = {
  "2W": ["LECCS", "Type 6", "Proprietary"],
  "4W": ["Type 2", "CCS2", "CHAdeMO"],
};

export default function VehicleForm({
  vehicle,
  register = false,
}: {
  vehicle?: Vehicle;
  register?: boolean;
}) {
  const [vehicleClass, setVehicleClass] = useState<"2W" | "4W">(vehicle?.vehicle_class ?? "4W");
  const [brand, setBrand] = useState(vehicle?.brand ?? "");
  const [model, setModel] = useState(vehicle?.model ?? "");
  const [ports, setPorts] = useState<string[]>(vehicle?.connectors ?? []);
  const catalogue = useAsync("vehicle-catalogue", () =>
    unwrap(api.GET("/api/v1/auth/vehicle-catalogue")),
  );
  const [preset, setPreset] = useState(vehicle?.catalogue_id ?? "");
  const selected = catalogue.data?.vehicles.find((v) => v.id === preset);
  const [variant, setVariant] = useState(vehicle?.variant ?? "");
  const [battery, setBattery] = useState(String(vehicle?.battery_kwh ?? ""));
  const [acLimit, setAcLimit] = useState(String(vehicle?.max_ac_kw ?? ""));
  const [dcLimit, setDcLimit] = useState(String(vehicle?.max_dc_kw ?? ""));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const number = (key: string) => (form.get(key) ? Number(form.get(key)) : null);
    const body: VehicleInput = {
      catalogue_id: preset || null,
      vehicle_class: vehicleClass,
      brand,
      model,
      variant,
      model_year: Number(form.get("model_year")),
      connectors: ports as VehicleInput["connectors"],
      full_range_km: Number(form.get("full_range_km")),
      battery_kwh: number("battery_kwh"),
      odometer_km: number("odometer_km"),
      battery_health_pct: number("battery_health_pct"),
      health_measured_on: String(form.get("health_measured_on")) || null,
      max_ac_kw: number("max_ac_kw"),
      max_dc_kw: number("max_dc_kw"),
    };
    if (!ports.length) {
      setStatus("Select at least one confirmed charging connector.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(
        register ? "/api/auth/register" : "/api/backend/api/v1/auth/vehicles",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            register
              ? {
                  name: form.get("name"),
                  email: form.get("email"),
                  password: form.get("password"),
                  vehicle: body,
                }
              : body,
          ),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "Check the vehicle fields, connectors and battery health date.",
        );
      // Full navigation discards anonymous state after the auth cookie is set.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (register) window.location.assign("/owner");
      else setStatus("Vehicle saved. Charger search and bookings will use this profile.");
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid max-w-3xl gap-5 [&_label]:min-w-0">
      {register && (
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-3 font-semibold">Your account</legend>
          <label>
            Name
            <Input name="name" required maxLength={120} autoComplete="name" />
          </label>
          <label>
            Email
            <Input name="email" type="email" required autoComplete="email" />
          </label>
          <label className="sm:col-span-2">
            Password
            <Input
              name="password"
              type="password"
              required
              minLength={10}
              maxLength={72}
              autoComplete="new-password"
            />
          </label>
        </fieldset>
      )}
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">Your vehicle</legend>
        <label>
          Vehicle type
          <NativeSelect
            value={vehicleClass}
            onChange={(e) => {
              setVehicleClass(e.target.value as "2W" | "4W");
              setPorts([]);
              setPreset("");
            }}
          >
            <option value="4W">Four-wheeler</option>
            <option value="2W">Two-wheeler</option>
          </NativeSelect>
        </label>
        <label>
          Manufacturer, model and battery variant
          <NativeSelect
            className="w-full"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              const selected = catalogue.data?.vehicles.find((p) => p.id === e.target.value);
              if (selected) {
                setBrand(selected.brand);
                setModel(selected.model);
                setPorts(selected.connectors);
                setVariant(selected.variant);
                setBattery(String(selected.battery_kwh));
                setAcLimit(String(selected.max_ac_kw ?? ""));
                setDcLimit(String(selected.max_dc_kw ?? ""));
              }
            }}
          >
            <option value="">Enter my own details</option>
            {catalogue.data?.vehicles
              .filter((p) => p.vehicle_class === vehicleClass)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.brand} {p.model} · {p.variant}
                </option>
              ))}
          </NativeSelect>
        </label>
        <label>
          Manufacturer
          <Input
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPreset("");
            }}
            required
            maxLength={80}
          />
        </label>
        <label>
          Model
          <Input
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              setPreset("");
            }}
            required
            maxLength={80}
          />
        </label>
        <label>
          Variant
          <Input
            name="variant"
            value={variant}
            onChange={(e) => {
              setVariant(e.target.value);
              setPreset("");
            }}
            maxLength={80}
          />
        </label>
        <label>
          Year of manufacture
          <Input
            name="model_year"
            type="number"
            required
            min={1990}
            max={new Date().getFullYear()}
            defaultValue={vehicle?.model_year}
          />
        </label>
      </fieldset>
      {catalogue.error && (
        <p role="status" className="text-sm">
          Manufacturer references unavailable. You can enter confirmed details manually.
        </p>
      )}
      {selected && catalogue.data && (
        <aside
          aria-label="Manufacturer specification reference"
          className="space-y-2 rounded-lg border bg-muted p-4 text-sm"
        >
          <p className="font-semibold">
            {selected.battery_kwh} kWh · {selected.capacity_basis}
          </p>
          <p>
            Published range {selected.published_range_km} km · {selected.range_basis}. Enter your
            own current full-charge range below.
          </p>
          <p>{selected.notes}</p>
          <p>
            Unknown charging limits stay blank. Confirm the exact year and trim in your manual
            before saving.
          </p>
          <p className="text-xs">References checked {catalogue.data.checked_on}</p>
          <ul className="flex flex-wrap gap-3">
            {selected.source_ids.map((id) => (
              <li key={id}>
                <a
                  className="underline"
                  href={catalogue.data!.sources[id].url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {catalogue.data!.sources[id].title}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <fieldset>
        <legend className="font-semibold">Confirmed charging connectors</legend>
        <p className="mb-3 text-sm text-muted-foreground">
          Check your exact variant’s manual. Network access may also be required.
        </p>
        <div className="flex flex-wrap gap-4">
          {connectors[vehicleClass].map((port) => (
            <label key={port} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={ports.includes(port)}
                onChange={(e) =>
                  setPorts(e.target.checked ? [...ports, port] : ports.filter((p) => p !== port))
                }
              />
              {port}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Current range at 100% (km)
          <Input
            name="full_range_km"
            type="number"
            required
            min={1}
            max={1500}
            step="any"
            defaultValue={vehicle?.full_range_km}
          />
        </label>
        <label>
          Battery capacity (kWh, optional)
          <Input
            name="battery_kwh"
            type="number"
            min={0.1}
            max={300}
            step="any"
            value={battery}
            onChange={(e) => setBattery(e.target.value)}
          />
        </label>
        <label>
          Odometer (km, optional)
          <Input
            name="odometer_km"
            type="number"
            min={0}
            max={2000000}
            defaultValue={vehicle?.odometer_km ?? ""}
          />
        </label>
      </div>
      <details className="border-y py-3">
        <summary className="cursor-pointer font-semibold">
          Battery health and charging limits
        </summary>
        <p className="my-3 text-sm text-muted-foreground">
          Enter a measured health reading if you have one. Manufacture year alone cannot measure
          battery health. Your current range already includes degradation.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Measured battery health (%)
            <Input
              name="battery_health_pct"
              type="number"
              min={1}
              max={100}
              step="any"
              defaultValue={vehicle?.battery_health_pct ?? ""}
            />
          </label>
          <label>
            Measurement date
            <Input
              name="health_measured_on"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              defaultValue={vehicle?.health_measured_on ?? ""}
            />
          </label>
          <label>
            Maximum AC charging (kW)
            <Input
              name="max_ac_kw"
              type="number"
              min={0.1}
              max={100}
              step="any"
              value={acLimit}
              onChange={(e) => setAcLimit(e.target.value)}
            />
          </label>
          <label>
            Maximum DC charging (kW)
            <Input
              name="max_dc_kw"
              type="number"
              min={0.1}
              max={1000}
              step="any"
              value={dcLimit}
              onChange={(e) => setDcLimit(e.target.value)}
            />
          </label>
        </div>
      </details>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" required className="mt-1" />I have checked the connectors and details
        for my vehicle.
      </label>
      <Button type="submit" loading={busy}>
        {register ? "Create driver account" : "Save vehicle"}
      </Button>
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
    </form>
  );
}
