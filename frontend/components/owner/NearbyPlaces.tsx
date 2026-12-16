"use client";

import { useState } from "react";
import type { components } from "@/lib/api/schema";
import { Input } from "@/components/ui/input";

export default function NearbyPlaces({
  places,
  rating,
  mapped,
  checkedOn,
  stationQuery,
}: {
  places: components["schemas"]["NearbyPlace"][];
  rating: string;
  mapped: components["schemas"]["MappedPlace"][];
  checkedOn?: string | null;
  stationQuery: string;
}) {
  const [minutes, setMinutes] = useState(45);
  const fits = places
    .filter((place) => place.visit_minutes + place.walk_minutes * 2 + 10 <= minutes)
    .slice(0, 3);
  const reviews = (query: string) =>
    `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`;
  return (
    <details className="border-y py-3">
      <summary className="cursor-pointer text-sm font-medium">
        Around this station · {rating}
      </summary>
      <p className="my-2 text-xs text-muted-foreground">
        Coverage reflects the range of nearby amenities. Check access and opening hours before
        leaving the bay.
      </p>
      <a
        className="text-sm font-semibold underline"
        href={reviews(stationQuery)}
        target="_blank"
        rel="noreferrer"
      >
        See nearby ratings on Google Maps
      </a>
      {mapped.length > 0 && (
        <div className="my-3 space-y-2">
          <h3 className="text-sm font-semibold">Mapped places within 1 km</h3>
          <ul className="space-y-2 text-sm">
            {mapped.map((place) => (
              <li key={place.source_url} className="flex flex-wrap items-baseline gap-x-2">
                <a className="underline" href={place.source_url} target="_blank" rel="noreferrer">
                  {place.name}
                </a>
                <span className="text-muted-foreground">
                  {place.category} · {place.distance_m} m straight line
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            ©{" "}
            <a
              className="underline"
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap contributors
            </a>{" "}
            · snapshot {checkedOn}
          </p>
        </div>
      )}
      {places.length > 0 && (
        <>
          <label className="my-3 grid max-w-xs gap-1 text-sm">
            Expected charging time (minutes)
            <Input
              type="number"
              min={10}
              max={180}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </label>
          <ul className="space-y-3">
            {fits.map((place, i) => (
              <li key={i} className="text-sm">
                <strong>{place.name}</strong>
                <p>{place.description}</p>
                <p className="text-muted-foreground">
                  {place.walk_minutes} min walk each way · {place.visit_minutes} min visit ·{" "}
                  {place.hours_note}
                </p>
                <p className="text-xs text-muted-foreground">
                  Checked {place.checked_on} · {place.source}
                </p>
              </li>
            ))}
          </ul>
          {!fits.length && (
            <p className="text-sm">No assessed nearby activity fits this charging window.</p>
          )}
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Return before charging finishes and respect the station’s next booking. This estimate does
        not reserve parking.
      </p>
    </details>
  );
}
