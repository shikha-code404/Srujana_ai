import { DEMAND_BINS, SCORE_BINS, windowLabel, type CellLayer, type Site } from "@/lib/planner";

function Item({ mark, children }: { mark: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="flex shrink-0">
        {mark}
      </span>
      <span>{children}</span>
    </li>
  );
}

export default function MapLegend({ layer, site }: { layer: CellLayer; site: Site | undefined }) {
  return (
    <div
      aria-label="Map legend"
      role="group"
      className="grid gap-2.5 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] px-3.5 py-3 text-xs sm:grid-cols-[1fr_1fr]"
    >
      {/* Observed Demand Scale (Amber) */}
      <div
        className={`space-y-1.5 rounded-lg border px-2.5 py-2 ${
          layer === "demand"
            ? "border-[#E6BE94] bg-[#FAF0E1]/65"
            : "border-[#D8D0C0] bg-[#F4F0E7]/45 opacity-80"
        }`}
      >
        <p className="font-semibold text-[#252925]">
          Observed demand: unmet CCS2 requests (7 days)
          {site && (
            <span className="font-normal text-[#5C6158] tabular-nums"> · {windowLabel(site)}</span>
          )}
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[#5C6158]">
          {DEMAND_BINS.map((bin) => (
            <Item
              key={bin.label}
              mark={
                <span
                  className="h-3 w-4 rounded-[3px] border border-[#252925]/30"
                  style={{ background: bin.color }}
                />
              }
            >
              <span className="tabular-nums">{bin.label}</span>
            </Item>
          ))}
          <Item
            mark={<span className="h-3 w-4 rounded-[3px] border border-dashed border-[#252925]" />}
          >
            Unavailable (&gt;3 km from station)
          </Item>
        </ul>
      </div>

      {/* Site Opportunity Scale (Deep Plum) + Map Symbols */}
      <div
        className={`space-y-1.5 rounded-lg border px-2.5 py-2 ${
          layer === "opportunity"
            ? "border-[#CEB0CD] bg-[#F3EAF3]/75"
            : "border-[#D8D0C0] bg-[#F4F0E7]/45 opacity-80"
        }`}
      >
        <p className="font-semibold text-[#252925]">
          Site opportunity: composite score / 100 (7d signals)
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[#5C6158]">
          {SCORE_BINS.map((bin) => (
            <Item
              key={bin.label}
              mark={
                <span
                  className="h-3 w-4 rounded-[3px] border border-[#252925]/30"
                  style={{ background: bin.color }}
                />
              }
            >
              <span className="tabular-nums">{bin.label}</span>
            </Item>
          ))}
        </ul>
      </div>

      {/* Distinct Map Marker Key */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[#D8D0C0] pt-2 text-[#5C6158] sm:col-span-2">
        <Item
          mark={<span className="size-3 rounded-full border-2 border-[#1B6B46] bg-[#E3EFE8]" />}
        >
          Existing station (circle)
        </Item>
        <Item
          mark={
            <span className="mx-0.5 size-2.5 rotate-45 border-2 border-[#252925] bg-[#FFFCF6]" />
          }
        >
          Candidate site (diamond with rank number)
        </Item>
      </ul>
    </div>
  );
}
