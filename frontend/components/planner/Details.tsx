import { Facts } from "@/components/planner/Preview";
import StatusChip from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PlannerStation } from "@/lib/api";
import { formatRupees } from "@/lib/format";
import {
  demandObserved,
  formatMonth,
  sourceLabel,
  stationSummary,
  windowLabel,
  type Selection,
  type Site,
} from "@/lib/planner";

function StationDetails({
  station,
  site,
  onSelect,
}: {
  station: PlannerStation;
  site?: Site;
  onSelect: (selection: Selection) => void;
}) {
  return (
    <>
      <p className="text-sm font-medium">{stationSummary(station).availability}</p>
      <ul aria-label="Charger inventory" className="divide-y rounded-lg border">
        {station.chargers.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 p-2 text-sm">
            <span>
              <strong>{c.code}</strong> · {c.charger_type} {c.power_kw} kW · {c.connector}
            </span>
            <StatusChip status={c.status} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        {site && (
          <Button
            className="h-auto min-h-10 py-1 whitespace-normal"
            onClick={() => onSelect({ kind: "cell", id: site.h3_index })}
          >
            Show candidate area: {site.label}
          </Button>
        )}
        <a
          className="text-sm underline"
          target="_blank"
          rel="noreferrer"
          href={`https://www.openstreetmap.org/?mlat=${station.lat}&mlon=${station.lng}#map=16/${station.lat}/${station.lng}`}
        >
          Open in OpenStreetMap
        </a>
      </div>
      <p className="text-xs text-muted-foreground">
        Planning view only. The station&apos;s operator manages bookings, faults and chargers.
      </p>
    </>
  );
}

function SiteDetails({
  site,
  stations,
  onSelect,
}: {
  site: Site;
  stations: PlannerStation[];
  onSelect: (selection: Selection) => void;
}) {
  const observed = demandObserved(site);
  const pay = site.payback_assumptions;
  const delay = site.mean_booking_start_delay_minutes;
  return (
    <>
      <section className="space-y-2">
        <h3 className="text-sm">Score {site.score} out of 100</h3>
        <table aria-label="Score drivers" className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1 font-medium">Driver</th>
              <th className="text-right font-medium">Points</th>
            </tr>
          </thead>
          <tbody>
            {site.score_parts.map((part) => (
              <tr key={part.key} className="border-b">
                <td className="py-1">
                  {part.label}
                  {part.sample_input && (
                    <span className="text-muted-foreground"> (sample input)</span>
                  )}
                </td>
                <td className="text-right whitespace-nowrap">
                  {part.available ? `${part.points} of ${part.max_points}` : "Unavailable"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="space-y-2">
        <h3 className="text-sm">Demand, {windowLabel(site)}</h3>
        <Facts
          rows={[
            ["Unmet CCS2 requests", observed ? site.unmet_7d : "Unavailable"],
            [
              "DC utilisation",
              site.utilisation_7d_pct === null ? "Unavailable" : `${site.utilisation_7d_pct}%`,
            ],
            [
              "Mean walk-in wait",
              site.mean_walk_in_wait_minutes === null
                ? "Unavailable: none measured"
                : `${site.mean_walk_in_wait_minutes} min (${site.measured_walk_ins_7d} measured)`,
            ],
            ["Booked-session start delay", delay === null ? "Unavailable" : `${delay} min`],
          ]}
        />
        {stations.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No station within 3 km, so nothing here records demand or use.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {stations.map((s) => (
              <Button
                key={s.id}
                variant="outline"
                className="h-auto min-h-9 py-1 whitespace-normal"
                onClick={() => onSelect({ kind: "station", id: s.id })}
              >
                Counted from {s.name}
              </Button>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm">Forecast</h3>
        <p className="text-sm">
          {site.projected_4w_growth_pct === null
            ? "Unavailable: this cell is outside the MH12 and MH14 registration coverage."
            : `${site.projected_4w_growth_pct}% projected 4W registration growth over the next 12 months. Source: ${sourceLabel(site.registration_source)} registrations, MH12 and MH14 combined${site.registration_through ? `, through ${formatMonth(site.registration_through)}` : ""}. It describes both RTOs together, not this cell.`}
        </p>
      </section>
      <section className="space-y-2">
        <h3 className="text-sm">
          Recommended: {site.charger_count} × {site.power_kw} kW CCS2
        </h3>
        <p className="text-sm">
          Illustrative payback {site.payback_years_low}–{site.payback_years_high} years per bay,
          assuming {formatRupees(pay.capex_inr_per_bay)} capital cost,{" "}
          {formatRupees(pay.margin_inr_per_kwh)} net margin per kWh and {pay.kwh_per_bay_day_low}–
          {pay.kwh_per_bay_day_high} kWh sold per bay per day.
        </p>
      </section>
    </>
  );
}

/** Opens over the planner, so the map and the selection stay exactly as they were. */
export default function Details({
  open,
  station,
  site,
  stations,
  sites,
  onSelect,
  onClose,
}: {
  open: boolean;
  station?: PlannerStation;
  site?: Site;
  stations: PlannerStation[];
  sites: Site[];
  onSelect: (selection: Selection) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open && Boolean(station || site)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug">{station?.name ?? site?.label}</DialogTitle>
          <DialogDescription>
            {station
              ? station.address
              : `Candidate site · ${site?.district ?? "district unavailable"}`}
          </DialogDescription>
        </DialogHeader>
        {station && (
          <StationDetails
            station={station}
            site={sites.find((s) => s.h3_index === station.candidate_h3)}
            onSelect={onSelect}
          />
        )}
        {site && (
          <SiteDetails
            site={site}
            stations={stations.filter((s) => site.station_ids.includes(s.id))}
            onSelect={onSelect}
          />
        )}
        <Button variant="outline" className="h-10" onClick={onClose}>
          Back to map
        </Button>
      </DialogContent>
    </Dialog>
  );
}
