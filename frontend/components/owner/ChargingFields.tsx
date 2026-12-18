import { quantity } from "@/lib/format";
import type { components } from "@/lib/api/schema";
import type { Connector } from "@/lib/api";
import type { Edition, VehicleClass } from "@/components/owner/CataloguePicker";
import { Input } from "@/components/ui/input";

type Schemas = components["schemas"];
const connectors: Record<VehicleClass, Connector[]> = {
  "2W": ["LECCS", "Type 6", "Proprietary"],
  "4W": ["Type 2", "CCS2", "CHAdeMO"],
};

export default function ChargingFields({
  type,
  vehicle,
  edition,
  catalogue,
}: {
  type: VehicleClass;
  vehicle?: Schemas["VehicleOut"];
  edition?: Edition;
  catalogue?: Schemas["VehicleCatalogue"];
}) {
  // Existing driver corrections take precedence over the manufacturer defaults.
  const defaults = vehicle ?? edition;
  const ports = defaults?.connectors ?? [];
  const range = edition?.published_range_km;

  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="font-semibold">Charging connectors</legend>
        <p className="mt-1 mb-2 text-xs text-muted-ink">
          {ports.length
            ? "Check the selected plugs against your vehicle."
            : "Select the plugs listed in your vehicle manual."}
          {defaults?.max_ac_kw != null && ` Maximum AC input is ${defaults.max_ac_kw} kW.`}
        </p>
        <div className="flex flex-wrap gap-2">
          {connectors[type].map((port) => (
            <label
              key={port}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border bg-paper px-3 font-medium has-checked:border-avail has-checked:bg-avail-soft has-checked:text-teal-ink"
            >
              <input
                type="checkbox"
                name="connectors"
                value={port}
                className="size-4 accent-avail"
                defaultChecked={ports.includes(port)}
              />
              {port}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="font-semibold">
            Current range at 100% (km)
            <Input
              type="number"
              name="full_range_km"
              required
              min={1}
              max={1500}
              step="any"
              inputMode="decimal"
              defaultValue={vehicle?.full_range_km}
              aria-describedby="range-hint"
            />
          </label>
          <p id="range-hint" className="mt-1 text-xs text-muted-ink">
            {range != null && `Published range is ${range} km. `}
            Enter the distance you get on a full charge today.
          </p>
        </div>
        <label className="font-semibold">
          Battery capacity (kWh)
          <Input
            name="battery_kwh"
            type="number"
            min={0.1}
            max={300}
            step="any"
            inputMode="decimal"
            defaultValue={defaults?.battery_kwh ?? ""}
            placeholder="If known"
          />
        </label>
        <label className="font-semibold">
          Odometer (km, optional)
          <Input
            name="odometer_km"
            type="number"
            min={0}
            max={2000000}
            step="any"
            inputMode="decimal"
            defaultValue={vehicle?.odometer_km ?? ""}
          />
        </label>
      </div>

      <div className="divide-y border-y">
        {edition && catalogue && (
          <aside aria-label="Manufacturer specification reference" className="py-3">
            <details>
              <summary className="cursor-pointer font-semibold">
                Manufacturer specifications
              </summary>
              <div className="mt-2 grid gap-2 text-xs text-muted-ink">
                <p>
                  {edition.battery_kwh == null
                    ? "Battery capacity unconfirmed."
                    : `${quantity(edition.battery_kwh)} kWh · ${edition.capacity_basis}`}
                </p>
                <p>
                  {range == null
                    ? "Published range unavailable."
                    : `Published range ${range} km · ${edition.range_basis}`}
                </p>
                <p>{edition.notes}</p>
                <p>References checked {catalogue.checked_on}</p>
                {edition.source_ids.map((id) => (
                  <a
                    key={id}
                    className="underline"
                    href={catalogue.sources[id].url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {catalogue.sources[id].title}
                  </a>
                ))}
              </div>
            </details>
          </aside>
        )}
        <details className="py-3">
          <summary className="cursor-pointer font-semibold">
            Battery health and charging limits
          </summary>
          <p className="my-3 text-xs text-muted-ink">
            Add a measured health reading with its date. Only enter confirmed vehicle input limits.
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
                defaultValue={defaults?.max_ac_kw ?? ""}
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
                defaultValue={vehicle?.max_dc_kw ?? ""}
              />
            </label>
          </div>
        </details>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-avail" />
        <span>
          I have checked my vehicle’s details against the owner’s manual and confirm that all
          information is accurate to the best of my knowledge.
        </span>
      </label>
    </div>
  );
}
