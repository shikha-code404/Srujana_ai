import { DEMAND_BINS, SCORE_BINS, windowLabel, type CellLayer, type Site } from "@/lib/planner";

function Item({ mark, children }: { mark: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1">
      <span aria-hidden className="flex">
        {mark}
      </span>
      {children}
    </li>
  );
}

export default function MapLegend({ layer, site }: { layer: CellLayer; site: Site | undefined }) {
  const bins = layer === "demand" ? DEMAND_BINS : layer === "opportunity" ? SCORE_BINS : [];
  return (
    <div aria-label="Map legend" role="group" className="space-y-1 text-xs">
      {layer !== "off" && (
        <p className="font-medium">
          {layer === "demand"
            ? "Observed demand: unmet CCS2 requests per cell, last 7 days"
            : "Site opportunity: composite score out of 100, demand signals from the last 7 days"}
          {site && (
            <span className="font-normal text-muted-foreground"> ({windowLabel(site)})</span>
          )}
        </p>
      )}
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {bins.map((bin) => (
          <Item
            key={bin.label}
            mark={<span className="h-3 w-4 border" style={{ background: bin.color }} />}
          >
            {bin.label}
          </Item>
        ))}
        {layer === "demand" && (
          <Item mark={<span className="h-3 w-4 border border-dashed border-foreground" />}>
            Unavailable (no station within 3 km)
          </Item>
        )}
        <Item mark={<span className="h-3 w-3 rounded-full border-2 border-foreground bg-mint" />}>
          Existing station
        </Item>
        <Item mark={<span className="mx-0.5 h-2.5 w-2.5 rotate-45 border-2 border-foreground" />}>
          Candidate site (rank number, in its cell&apos;s colour)
        </Item>
      </ul>
    </div>
  );
}
