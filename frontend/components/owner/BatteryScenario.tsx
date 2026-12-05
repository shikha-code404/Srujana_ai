"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

export default function BatteryScenario({ year, type }: { year: number; type: string }) {
  const [annual, setAnnual] = useState("");
  const age = Math.max(0, new Date().getFullYear() - year);
  const loss = Number(annual);
  const valid = annual !== "" && loss >= 0 && loss <= 10;
  return (
    <details className="max-w-3xl border-y py-4">
      <summary className="cursor-pointer font-semibold">
        Explore an age-based battery scenario
      </summary>
      <p className="my-3 text-sm text-muted-foreground">
        Vehicle age is approximately {age} years based on manufacture year. Enter an annual loss
        assumption to explore its effect. This scenario does not measure your battery and does not
        reduce your current driving range again.
      </p>
      <label className="grid max-w-xs gap-1 text-sm">
        Assumed annual capacity loss (%)
        <Input
          type="number"
          min={0}
          max={10}
          step={0.1}
          value={annual}
          onChange={(e) => setAnnual(e.target.value)}
        />
      </label>
      {valid && (
        <p aria-live="polite" className="mt-3 text-sm">
          Illustrative remaining capacity after {age} years at {loss}% annual loss is{" "}
          {(100 * Math.pow(1 - loss / 100, age)).toFixed(1)}%.
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {type === "4W"
          ? "Geotab’s 2026 fleet study reported 2.3% average annual degradation, with variation across usage and vehicles."
          : "A fleet-car average has not been validated for your two-wheeler."}{" "}
        Use a measured reading or observed full-charge range for planning.{" "}
        <a
          href="https://www.geotab.com/uk/press-release/ev-battery-health-degradation-fast-charging-study/"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Study and limitations
        </a>
      </p>
    </details>
  );
}
