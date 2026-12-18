"use client";
import { quantity } from "@/lib/format";

import { useState } from "react";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { components } from "@/lib/api/schema";

type Place = components["schemas"]["NearbyPlace"];

export default function StationSettings({ stationId }: { stationId: number }) {
  const station = useAsync(`station-settings-${stationId}`, () =>
    unwrap(
      api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: stationId } } }),
    ),
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function savePlaces(places: Place[]) {
    setBusy(true);
    setMessage("");
    try {
      await unwrap(
        api.POST("/api/v1/operator/stations/{station_id}/nearby", {
          params: { path: { station_id: stationId } },
          body: { places },
        }),
      );
      station.reload();
      setMessage("Nearby places saved.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-4 rounded-xl border bg-card p-4">
      <summary className="min-h-11 cursor-pointer font-semibold">
        Station compatibility and nearby amenities
      </summary>
      {station.error && <p role="alert">{station.error}</p>}
      <div className="my-4 space-y-4">
        {station.data?.chargers.map((charger) => (
          <form
            key={charger.id}
            className="grid gap-2 border-b pb-4 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setBusy(true);
              setMessage("");
              try {
                await unwrap(
                  api.POST("/api/v1/operator/chargers/{charger_id}/support", {
                    params: { path: { charger_id: charger.id } },
                    body: {
                      code: charger.code,
                      connector: charger.connector,
                      charger_type: charger.charger_type,
                      power_kw: charger.power_kw,
                      price_per_kwh: String(charger.price_per_kwh),
                      supported_brands: String(form.get("brands"))
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      supported_models: String(form.get("models"))
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      access_notes: String(form.get("notes")),
                    },
                  }),
                );
                station.reload();
                setMessage("Charger support saved.");
              } catch (error) {
                setMessage((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="sm:col-span-2 font-medium">
              {charger.code} · {charger.connector} · {charger.charger_type}{" "}
              {quantity(charger.power_kw)} kW
            </p>
            <label className="text-sm">
              Supported two-wheeler brands
              <Input name="brands" defaultValue={charger.supported_brands?.join(", ")} />
            </label>
            <label className="text-sm">
              Model restrictions
              <Input name="models" defaultValue={charger.supported_models?.join(", ")} />
            </label>
            <label className="text-sm">
              Access requirements
              <Input name="notes" defaultValue={charger.access_notes} maxLength={300} />
            </label>
            <Button type="submit" loading={busy} variant="outline">
              Save {charger.code} support
            </Button>
          </form>
        ))}
      </div>
      <p className="my-3 text-sm text-muted-foreground">
        Nearby amenities appear below charging details. Declare a source and check date. Opening
        hours remain operator-declared.
      </p>
      <ul>
        {station.data?.nearby_places?.map((place, i) => (
          <li key={i} className="flex items-center justify-between border-b py-2 text-sm">
            <span>
              {place.name} · {place.walk_minutes} min walk
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                savePlaces((station.data!.nearby_places ?? []).filter((_, index) => index !== i))
              }
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const f = new FormData(event.currentTarget);
          savePlaces([
            ...(station.data?.nearby_places ?? []),
            {
              name: String(f.get("name")),
              category: String(f.get("category")) as Place["category"],
              walk_minutes: Number(f.get("walk")),
              visit_minutes: Number(f.get("visit")),
              description: String(f.get("description")),
              hours_note: String(f.get("hours")),
              source: String(f.get("source")),
              checked_on: String(f.get("date")),
            },
          ]);
        }}
      >
        <label>
          Name
          <Input name="name" required maxLength={120} />
        </label>
        <label>
          Category
          <NativeSelect name="category">
            {["food", "cafe", "park", "shopping", "other"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
        </label>
        <label>
          Walk each way (minutes)
          <Input name="walk" type="number" required min={0} max={30} />
        </label>
        <label>
          Typical visit (minutes)
          <Input name="visit" type="number" required min={5} max={120} />
        </label>
        <label>
          Short description
          <Input name="description" required maxLength={250} />
        </label>
        <label>
          Opening hours note
          <Input name="hours" required maxLength={150} defaultValue="Opening hours unverified" />
        </label>
        <label>
          Source or verification reference
          <Input name="source" required maxLength={300} />
        </label>
        <label>
          Checked on
          <Input name="date" type="date" required max={new Date().toISOString().slice(0, 10)} />
        </label>
        <Button
          disabled={!station.data || busy || (station.data.nearby_places?.length ?? 0) >= 8}
          type="submit"
        >
          Add nearby place
        </Button>
      </form>
      {message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
    </details>
  );
}
