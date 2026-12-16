"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { api, unwrap } from "@/lib/api";
import { OWNER_LANDMARKS, PLACES } from "@/lib/places";

export type Point = { name: string; lat: number; lng: number };
export const places: Point[] = [
  ...Object.entries(PLACES).map(([name, [lat, lng]]) => ({ name, lat, lng })),
  ...OWNER_LANDMARKS,
  { name: "Pune", lat: 18.5204, lng: 73.8567 },
  { name: "Mumbai", lat: 19.076, lng: 72.8777 },
  { name: "Vashi", lat: 19.077, lng: 72.998 },
  { name: "Navi Mumbai", lat: 19.033, lng: 73.0297 },
];
export const place = (name: string) => places.find((p) => p.name === name)!;

export function resolvePoint(text: string): Point | undefined {
  const value = text.trim();
  const local = places.find((p) => p.name.toLowerCase() === value.toLowerCase());
  if (local) return local;
  if (!/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(value)) return;
  const [lat, lng] = value.split(",").map(Number);
  if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { name: value, lat, lng };
}

export default function TripPlace({
  label,
  point,
  text,
  onChange,
}: {
  label: string;
  point?: Point;
  text: string;
  onChange: (text: string, point?: Point) => void;
}) {
  const [open, setOpen] = useState(false);
  const [lookup, setLookup] = useState<{ query: string; items: Point[]; message: string }>();
  const local = places.filter((p) => p.name.toLowerCase().includes(text.trim().toLowerCase()));
  const remote = lookup?.query === text ? lookup : undefined;
  const results = remote?.items ?? local;
  async function search() {
    setOpen(true);
    setLookup({ query: text, items: [], message: "Searching addresses…" });
    try {
      const data = await unwrap(
        api.POST("/api/v1/places/search", { body: { query: text.trim() } }),
      );
      const items = data.map((p) => ({
        ...p,
        name: p.address === p.name ? p.name : p.name + ", " + p.address,
      }));
      setLookup({
        query: text,
        items,
        message: items.length ? "" : "No match in the service area. Try a map pin.",
      });
    } catch (e) {
      setLookup({
        query: text,
        items: [],
        message: (e as Error).message + " You can also drop a pin.",
      });
    }
  }
  return (
    <div
      className="relative min-w-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label className="block text-sm font-semibold" htmlFor={label}>
        {label}
      </label>
      <div className="relative mt-1">
        <Input
          id={label}
          autoComplete="off"
          required
          value={text}
          placeholder="Address or latitude, longitude"
          className="pr-11"
          onFocus={(e) => {
            e.target.select();
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && !point && text.trim().length >= 3) {
              e.preventDefault();
              void search();
            }
          }}
          onChange={(e) => {
            setOpen(true);
            setLookup(undefined);
            onChange(e.target.value, resolvePoint(e.target.value));
          }}
        />
        <button
          type="button"
          aria-label={"Search " + label + " addresses"}
          disabled={text.trim().length < 3}
          className="absolute right-0 top-0 grid size-10 place-items-center text-burnt disabled:opacity-40"
          onClick={search}
        >
          <Search size={17} />
        </button>
      </div>
      {open && (!point || remote) && (
        <div className="absolute inset-x-0 top-full z-[500] mt-1 max-h-56 overflow-auto rounded-lg border bg-card p-1 shadow-lg">
          {results.map((p) => (
            <button
              key={p.name + p.lat + p.lng}
              type="button"
              onClick={() => {
                onChange(p.name, p);
                setOpen(false);
                setLookup(undefined);
              }}
              className="block w-full rounded-md p-2 text-left text-sm hover:bg-muted focus:bg-muted"
            >
              {p.name}
            </button>
          ))}
          {remote?.message && (
            <p className="p-2 text-sm" role="status">
              {remote.message}
            </p>
          )}
          {!remote && text.trim().length >= 3 && (
            <button
              type="button"
              className="w-full p-2 text-left text-sm font-semibold text-burnt"
              onClick={search}
            >
              Search for this address
            </button>
          )}
        </div>
      )}
    </div>
  );
}
