"use client";

import { useState } from "react";
import type { components } from "@/lib/api/schema";
import { Input } from "@/components/ui/input";

export default function NearbyPlaces({
  places,
  rating,
}: {
  places: components["schemas"]["NearbyPlace"][];
  rating: string;
}) {
  const [minutes, setMinutes] = useState(45);
  const fits = places
    .filter((place) => place.visit_minutes + place.walk_minutes * 2 + 10 <= minutes)
    .slice(0, 3);
  return (
    <details className="border-y py-3">
      <summary className="cursor-pointer text-sm font-medium">
        Around this station · {rating}
      </summary>
      <p className="my-2 text-xs text-muted-foreground">
        Operator-submitted places, separate from customer reviews. Check opening hours. Suggestions
        include the return walk and a 10-minute return buffer.
      </p>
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
      <p className="mt-3 text-xs text-muted-foreground">
        Return before charging finishes and respect the station’s next booking. This estimate does
        not reserve parking.
      </p>
    </details>
  );
}
