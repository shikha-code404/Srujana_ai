"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import type { Site } from "@/lib/planner";
import { demandObserved } from "@/lib/planner";
import { Button } from "@/components/ui/button";

type Schema = components["schemas"];
type Facts = Schema["DestinationFacts"] | Schema["SiteFacts"];

function Advice({ facts, fallback }: { facts: Facts; fallback: string }) {
  const planner = facts.kind === "site";
  const [started, setStarted] = useState(!planner);
  const [tip, setTip] = useState<string | null>();
  const payload = JSON.stringify(facts);
  useEffect(() => {
    if (!started) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      active = false;
      controller.abort();
      setTip(null);
    }, 5500);
    const finish = (value: string | null) => {
      clearTimeout(timer);
      if (active) setTip(value);
    };
    if (location.pathname.startsWith("/sandbox/")) {
      Promise.resolve().then(() => finish(null));
    } else {
      void api
        .POST("/api/v1/advice", { body: JSON.parse(payload), signal: controller.signal })
        .then(
          ({ data }) => finish(data?.tip ?? null),
          () => finish(null),
        );
    }
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [started, payload]);
  if (!started)
    return (
      <Button type="button" variant="outline" onClick={() => setStarted(true)}>
        <Sparkles aria-hidden />
        Generate AI recommendation
      </Button>
    );
  return (
    <aside
      aria-live="polite"
      className="rounded-xl border border-warm-border bg-limestone p-4 text-sm text-pine"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <Sparkles className="size-4 text-burnt" aria-hidden />
        {planner ? "Site recommendation" : "Destination charging advice"}
      </h3>
      <p className="mt-2">{fallback}</p>
      {tip ? (
        <p className="mt-2">
          <strong>AI suggestion · </strong>
          {tip}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted-ink">
          {tip === undefined
            ? "Checking for an additional suggestion…"
            : "Based on calculated data · No AI used"}
        </p>
      )}
    </aside>
  );
}

export function SiteAdvice({ site }: { site: Site }) {
  const unmet = demandObserved(site) ? site.unmet_7d : null;
  const facts: Schema["SiteFacts"] = {
    kind: "site",
    unmet,
    chargers: site.nearby_fast_chargers,
    utilisation: site.utilisation_7d_pct,
  };
  const fallback =
    unmet === null
      ? "No nearby station records demand here. Measure passing EV traffic and check grid access before choosing capacity."
      : unmet > 0
        ? `Review the ${unmet} unmet CCS2 requests from the last seven days. Check for outages first, then simulate an extra fast charger and compare the requests served.`
        : "No unmet CCS2 requests were recorded in the last seven days. Check peak occupancy over a longer period before expanding.";
  return <Advice key={site.h3_index + JSON.stringify(facts)} facts={facts} fallback={fallback} />;
}

export function DestinationAdvice({
  plan,
  range,
  battery,
}: {
  plan: Schema["TripOut"];
  range: number;
  battery: number;
}) {
  const nearest = plan.destination_chargers?.[0];
  const remaining = (range * battery) / 100 - plan.road_distance_km;
  const requires = remaining - (nearest?.distance_km ?? 0) < range * 0.15;
  const facts: Schema["DestinationFacts"] = {
    kind: "destination",
    arrival_pct: Math.max(0, Math.min(100, (100 * remaining) / range)),
    requires_charge: requires,
    nearest_km: nearest?.distance_km ?? null,
    expected_free: nearest?.availability === "expected_free",
  };
  const fallback =
    (requires
      ? plan.enough_range
        ? "The destination is within range. Continuing to the nearest charger would use part of your 15% reserve. "
        : "Charge before arrival to preserve your 15% reserve. "
      : "") +
    (!nearest
      ? "No compatible destination bay was confirmed. Check nearby stations before leaving."
      : nearest.availability === "expected_free"
        ? `${nearest.name} is the closest match. Confirm a slot before relying on it for your return journey.`
        : `Availability at ${nearest.name} is uncertain. Check the schedule${plan.destination_chargers?.[1] ? " and compare " + plan.destination_chargers[1].name : ""} before departure.`);
  return <Advice key={JSON.stringify(facts)} facts={facts} fallback={fallback} />;
}
