"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import Field from "@/components/Field";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import StationList from "@/components/StationList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap, type Connector } from "@/lib/api";
import { DEFAULT_PLACE, findPlace, PLACES } from "@/lib/places";

const StationMap = dynamic(() => import("@/components/StationMap"), {
  ssr: false,
  loading: () => <LoadingState label="Loading map…" />,
});

const CONNECTORS: Connector[] = ["CCS2", "Type 2", "CHAdeMO"];
const RADIUS_KM = 15;

function Toggle<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-muted p-1">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-medium ${
            value === key ? "bg-mint text-mint-ink" : ""
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export default function OwnerHome() {
  const [mode, setMode] = useState<"near" | "corridor">("near");
  const [view, setView] = useState<"map" | "list">("list");
  const [text, setText] = useState(DEFAULT_PLACE);
  const [place, setPlace] = useState(DEFAULT_PLACE);
  const [connector, setConnector] = useState<Connector | "">("");
  const [minPower, setMinPower] = useState(0);
  const [placeError, setPlaceError] = useState<string>();

  const key = `${mode}|${mode === "near" ? place : ""}|${connector}|${minPower}`;
  const { data, error, loading, reload } = useAsync(key, () => {
    const [lat, lng] = PLACES[place];
    const filter = { connector: connector || undefined, min_power_kw: minPower || undefined };
    return unwrap(
      api.GET("/api/v1/stations", {
        params: {
          query:
            mode === "corridor"
              ? { corridor: "pune-mumbai", ...filter }
              : { near: `${lat},${lng}`, radius_km: RADIUS_KM, ...filter },
        },
      }),
    );
  });

  function search(event: React.FormEvent) {
    event.preventDefault();
    const found = findPlace(text);
    if (!found) {
      setPlaceError("Unknown place. Try Baner, Hinjewadi, Kothrud or Lonavala.");
      return;
    }
    setPlaceError(undefined);
    setText(found.name);
    setPlace(found.name);
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl">Find a charger</h1>
      <Toggle
        label="Search type"
        value={mode}
        onChange={setMode}
        options={[
          ["near", "Near me"],
          ["corridor", "Pune → Mumbai"],
        ]}
      />
      {mode === "near" && (
        <form onSubmit={search} noValidate className="flex items-start gap-2">
          <div className="flex-1">
            <Field id="place" label="Where are you?" error={placeError}>
              <Input
                id="place"
                list="places"
                className="h-11"
                value={text}
                aria-invalid={!!placeError}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <datalist id="places">
              {Object.keys(PLACES).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <Button type="submit" className="mt-5 h-11">
            Search
          </Button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <NativeSelect
          aria-label="Connector"
          className="w-full"
          value={connector}
          onChange={(e) => setConnector(e.target.value as Connector | "")}
        >
          <NativeSelectOption value="">Any connector</NativeSelectOption>
          {CONNECTORS.map((c) => (
            <NativeSelectOption key={c} value={c}>
              {c}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Minimum charger power"
          className="w-full"
          value={minPower}
          onChange={(event) => setMinPower(Number(event.target.value))}
        >
          <NativeSelectOption value={0}>Any power</NativeSelectOption>
          <NativeSelectOption value={30}>30 kW or more</NativeSelectOption>
          <NativeSelectOption value={50}>50 kW or more</NativeSelectOption>
          <NativeSelectOption value={60}>60 kW or more</NativeSelectOption>
        </NativeSelect>
        <div className="col-span-2 sm:col-span-1">
          <Toggle
            label="View"
            value={view}
            onChange={setView}
            options={[
              ["list", "List"],
              ["map", "Map"],
            ]}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {mode === "near"
          ? `Within ${RADIUS_KM} km of ${place}, nearest first`
          : "Expressway stations in order from Pune"}
      </p>

      {loading && <LoadingState label="Finding stations…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState>No stations match. Try a different connector, power or place.</EmptyState>
      )}
      {data && data.length > 0 && view === "list" && <StationList stations={data} />}
      {data && data.length > 0 && view === "map" && (
        <div className="isolate h-[60vh] min-h-80 overflow-hidden rounded-xl border">
          <StationMap stations={data} />
        </div>
      )}
    </div>
  );
}
