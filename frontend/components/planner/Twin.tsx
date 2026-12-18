import { api, unwrap } from "@/lib/api";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/States";
import { useState, type Dispatch, type SetStateAction } from "react";
import type { components } from "@/lib/api/schema";
import { NativeSelect } from "@/components/ui/native-select";
type Proposal = components["schemas"]["Proposal"] & { power?: number };
export const defaults: Proposal[] = [1, 3].map((bays) => ({
  lat: 18.755,
  lng: 73.41,
  bays,
  connector: "CCS2",
}));
function totals(groups: Record<string, number>) {
  return Object.entries(groups)
    .map(([key, n]) => key.replaceAll("_", " ") + " · " + n)
    .join(", ");
}
type Props = {
  places: Proposal[];
  setPlaces: Dispatch<SetStateAction<Proposal[]>>;
  active: number | null;
  setActive: (index: number | null) => void;
  pick: (lat: number, lng: number) => void;
};
export function Twin({ places, setPlaces, active, setActive, pick }: Props) {
  const [run, setRun] = useState(places);
  const result = useAsync(active === null ? null : JSON.stringify(run), () =>
    unwrap(api.POST("/api/v1/analytics/digital-twin", { body: { first: run[0], second: run[1] } })),
  );
  useInterval(result.reload, 30000);
  const data = result.data;
  return (
    <section className="rounded-xl border border-warm-border bg-paper p-3 text-sm">
      <Button
        variant="outline"
        aria-expanded={active !== null}
        onClick={() => setActive(active === null ? 0 : null)}
      >
        {active === null ? "Demand & digital twin" : "Close digital twin"}
      </Button>
      {active !== null && (
        <div className="mt-3 grid gap-3">
          <p>
            Choose A or B and tap the map or enter coordinates. Each scenario adds one virtual
            station.
          </p>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setRun(places);
              result.reload();
            }}
          >
            {places.map((p, i) => {
              function update(changes: Partial<Proposal>) {
                setPlaces((old) =>
                  old.map((point, j) => (j === i ? { ...point, ...changes } : point)),
                );
              }
              return (
                <fieldset
                  key={i}
                  className="grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-limestone p-3 xl:grid-cols-4"
                >
                  <legend>
                    <Button
                      type="button"
                      aria-pressed={active === i}
                      variant={active === i ? "default" : "outline"}
                      onClick={() => setActive(i)}
                    >
                      Place {i ? "B" : "A"} on map
                    </Button>
                  </legend>
                  {(["lat", "lng", "bays"] as const).map((key) => (
                    <label key={key}>
                      {key === "lat" ? "Latitude" : key === "lng" ? "Longitude" : "Chargers"}
                      <Input
                        type="number"
                        required
                        min={key === "lat" ? 18 : key === "lng" ? 72.8 : 1}
                        max={key === "lat" ? 19.5 : key === "lng" ? 74.6 : 100}
                        step={key === "bays" ? 1 : "any"}
                        value={p[key] || ""}
                        onChange={(e) => update({ [key]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                  {typeof window !== "undefined" && location.pathname.startsWith("/sandbox/") && (
                    <label>
                      Power per charger (kW)
                      <Input
                        required
                        type="number"
                        min={1}
                        max={350}
                        value={p.power ?? 60}
                        onChange={(e) => update({ power: Number(e.target.value) })}
                      />
                    </label>
                  )}
                  <label>
                    Connector
                    <NativeSelect
                      value={p.connector}
                      onChange={(e) =>
                        update({ connector: e.target.value as Proposal["connector"] })
                      }
                    >
                      {["CCS2", "Type 2", "CHAdeMO", "LECCS", "Type 6", "Proprietary"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </NativeSelect>
                  </label>
                </fieldset>
              );
            })}
            <Button disabled={result.loading}>Compare proposals</Button>
          </form>
          {result.loading && <LoadingState label="Replaying requests…" />}
          {result.error && <ErrorState message={result.error} onRetry={result.reload} />}
          {JSON.stringify(places) !== JSON.stringify(run) ? (
            <p role="status">Compare to update the estimates.</p>
          ) : (
            data && (
              <div className="grid gap-2" aria-live="polite">
                <h3 className="font-bold">
                  Pilot simulation · {data.total} missed requests in 7 days
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[data.first, data.second].map((impact, i) => (
                    <div key={i} className="rounded-lg border border-warm-border p-3">
                      <strong>
                        {i ? "B" : "A"} · {impact.served} potentially served
                      </strong>
                      <p>
                        {impact.nearby} nearby · {impact.compatible} connector matches
                      </p>
                      <p>{impact.remaining} remaining across the pilot</p>
                    </div>
                  ))}
                </div>
                <p className="text-muted-ink">
                  Replays slots in start order within 5 km of each requested station. Assumes
                  working bays and matching plugs. Power, brand restrictions, road distance and
                  later bookings can reduce the benefit.
                </p>
                <h3 className="font-bold">Where requests failed</h3>
                {!data.areas.length && <p>No missed requests this week.</p>}
                {data.areas.map((area) => (
                  <details key={area.station}>
                    <summary className="cursor-pointer py-2">
                      {area.station} · {area.requests}{" "}
                      {area.requests === 1 ? "request" : "requests"}
                    </summary>
                    <p>
                      Station ·{" "}
                      {totals(area.reasons).replace("charger faulty", "faulty or offline")}
                    </p>
                    <p>Within 5 km · {totals(area.nearby)}</p>
                    <p>{totals(area.connectors)}</p>
                    <p>Suggestions marked too far · {area.too_far}</p>
                    <Button variant="outline" onClick={() => pick(area.lat, area.lng)}>
                      Use for {active ? "B" : "A"}
                    </Button>
                  </details>
                ))}
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
}
