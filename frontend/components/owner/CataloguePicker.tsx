"use client";

import { useState } from "react";
import { CarFront, Check, Motorbike, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { components } from "@/lib/api/schema";

export type Edition = components["schemas"]["CatalogueVehicle"];
export type VehicleClass = Edition["vehicle_class"];

const types = [
  { id: "2W", label: "2-wheeler", Icon: Motorbike },
  { id: "4W", label: "4-wheeler", Icon: CarFront },
] as const;

export function VehicleTypes({
  value,
  onChange,
}: {
  value?: VehicleClass;
  onChange: (type: VehicleClass) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Vehicle type</legend>
      <div className="grid grid-cols-2 gap-3">
        {types.map(({ id, label, Icon }) => (
          <label
            key={id}
            className="relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border bg-paper px-2 py-4 font-semibold transition-colors hover:border-pine has-checked:border-avail has-checked:bg-avail-soft has-checked:text-teal-ink has-focus-visible:ring-2 has-focus-visible:ring-burnt"
          >
            <input
              type="radio"
              name="vehicle_class"
              className="sr-only"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              required
            />
            <Icon aria-hidden className="size-8" strokeWidth={1.6} />
            {label}
            {value === id && <Check className="absolute top-2 right-2 size-4" aria-hidden />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function searchable(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+]/g, "");
}

export default function CataloguePicker({
  entries,
  value,
  onPick,
  onManual,
}: {
  entries: Edition[];
  value: string;
  onPick: (entry: Edition) => void;
  onManual: () => void;
}) {
  const [query, setQuery] = useState("");
  const terms = query.trim().split(/\s+/).map(searchable);
  const results = entries.filter((entry) => {
    const text = searchable(`${entry.brand} ${entry.model} ${entry.variant}`);
    return terms.every((term) => text.includes(term));
  });
  function pick(entry: Edition) {
    setQuery("");
    onPick(entry);
  }
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-1.5">
        <label htmlFor="vehicle-search" className="font-semibold">
          Quick search
        </label>
        <div className="relative">
          <Search aria-hidden className="absolute top-3 left-3 size-4 text-muted-ink" />
          <Input
            type="search"
            id="vehicle-search"
            autoComplete="off"
            className="pl-9"
            value={query}
            placeholder="Brand, model or variant"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) {
                e.preventDefault();
                if (results.length === 1) pick(results[0]);
              }
            }}
          />
        </div>
        {query.trim() &&
          (results.length ? (
            <ul
              aria-label="Matching vehicles"
              className="max-h-56 divide-y overflow-y-auto rounded-lg border bg-paper"
            >
              {results.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className="grid w-full gap-0.5 px-3 py-2.5 text-left hover:bg-sand focus-visible:bg-sand"
                    onClick={() => pick(entry)}
                  >
                    <span className="font-semibold">
                      {entry.brand} {entry.model}
                    </span>
                    <span className="text-xs text-muted-ink">{entry.variant}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="text-sm text-muted-ink">
              No matches. Try another model or enter your details manually.
            </p>
          ))}
      </div>
      <label className="grid min-w-0 gap-1.5 font-semibold">
        Or select a model and variant
        <NativeSelect
          className="w-full min-w-0"
          value={value}
          required
          onChange={(e) => {
            const entry = entries.find((item) => item.id === e.target.value);
            if (entry) pick(entry);
          }}
        >
          <option value="" disabled>
            Choose a vehicle
          </option>
          {entries.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.brand} {entry.model} · {entry.variant}
            </option>
          ))}
        </NativeSelect>
      </label>
      <button
        type="button"
        onClick={onManual}
        className="justify-self-start font-semibold text-burnt hover:underline"
      >
        Enter vehicle manually
      </button>
    </div>
  );
}
