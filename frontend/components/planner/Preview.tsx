import { ArrowRight, MapPin, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PlannerStation } from "@/lib/api";
import { demandObserved, stationSummary, type Site } from "@/lib/planner";

export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="min-w-0 font-medium text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function stationRows(station: PlannerStation): [string, React.ReactNode][] {
  const summary = stationSummary(station);
  return [
    ["Availability", summary.availability],
    ["Chargers", summary.count],
    ["Connectors", summary.connectors],
    ["Maximum power", `${summary.maxPower} kW`],
  ];
}

function siteRows(site: Site): [string, React.ReactNode][] {
  return [
    ["Score", `${site.score} out of 100`],
    [
      "Unmet CCS2 requests",
      demandObserved(site) ? `${site.unmet_7d} in 7 days` : "Unavailable: no station nearby",
    ],
    ["Nearby fast chargers", site.nearby_fast_chargers],
  ];
}

/** The quick summary shown beside the map on desktop, or as a compact bottom sheet on mobile. */
export default function Preview({
  station,
  site,
  rank,
  hidden,
  onDetails,
  onClear,
}: {
  station?: PlannerStation;
  site?: Site;
  rank?: number;
  hidden: boolean;
  onDetails: () => void;
  onClear: () => void;
}) {
  if (!station && !site) {
    return (
      <section
        aria-label="Selected location"
        className="hidden rounded-xl border border-dashed border-[#D8D0C0] bg-[#FFFCF6] p-4 lg:block"
      >
        <p className="text-sm text-[#5C6158]">
          Select a station pin, H3 cell, or site row below to inspect its summary and open full
          details.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Selected location"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[460] space-y-3 rounded-xl border border-[#A13E22] bg-[#FFFCF6] p-4 shadow-xl lg:static lg:z-auto lg:border-[#D8D0C0] lg:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                station ? "bg-[#E3EFE8] text-[#134D32]" : "bg-[#F3EAF3] text-[#642962]"
              }`}
            >
              {station ? (
                <>
                  <MapPin className="size-3" aria-hidden /> Existing station
                </>
              ) : (
                <>
                  <Target className="size-3" aria-hidden /> Candidate site
                  {rank ? ` · #${rank}` : ""}
                </>
              )}
            </span>
          </div>
          <h3 className="mt-1 truncate text-base font-bold text-[#252925]">
            {station?.name ?? site?.label}
          </h3>
          {hidden && (
            <p className="mt-0.5 text-xs font-medium text-[#A62B21]">
              Pin hidden by active map filters or pin toggles.
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="Clear selection"
          onClick={onClear}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] text-[#5C6158] hover:bg-[#EAE3D3] hover:text-[#252925] focus-visible:outline-2 focus-visible:outline-[#A13E22]"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <Facts rows={station ? stationRows(station) : siteRows(site!)} />

      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="flex-1" onClick={onDetails}>
          <span>View full details</span>
          <ArrowRight className="size-4" aria-hidden />
        </Button>
        <Button size="sm" variant="outline" onClick={onClear}>
          Clear
        </Button>
      </div>
    </section>
  );
}
