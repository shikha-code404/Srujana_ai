import { Button } from "@/components/ui/button";
import type { PlannerStation } from "@/lib/api";
import { demandObserved, stationSummary, type Site } from "@/lib/planner";

export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function stationRows(station: PlannerStation): [string, React.ReactNode][] {
  const summary = stationSummary(station);
  return [
    ["Chargers", summary.count],
    ["Connectors", summary.connectors],
    ["Maximum power", `${summary.maxPower} kW`],
    ["Availability", summary.availability],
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

/** The quick summary shown beside the map for whatever is selected. */
export default function Preview({
  station,
  site,
  hidden,
  onDetails,
  onClear,
}: {
  station?: PlannerStation;
  site?: Site;
  hidden: boolean;
  onDetails: () => void;
  onClear: () => void;
}) {
  if (!station && !site) {
    return (
      <section aria-label="Selected location" className="rounded-xl border border-dashed p-4">
        <p className="text-sm text-muted-foreground">
          Select a pin, a cell or a row in the lists to see its summary.
        </p>
      </section>
    );
  }
  return (
    <section aria-label="Selected location" className="space-y-3 rounded-xl border-2 p-4">
      <div>
        <p className="text-xs text-muted-foreground">
          {station ? "Existing station" : "Candidate site"}
        </p>
        <h3 className="text-base">{station?.name ?? site?.label}</h3>
        {hidden && (
          <p className="text-xs text-danger">Its pin is hidden by the current map settings.</p>
        )}
      </div>
      <Facts rows={station ? stationRows(station) : siteRows(site!)} />
      <div className="flex flex-wrap gap-2">
        <Button className="h-10" onClick={onDetails}>
          View full details
        </Button>
        <Button variant="outline" className="h-10" onClick={onClear}>
          Clear
        </Button>
      </div>
    </section>
  );
}
