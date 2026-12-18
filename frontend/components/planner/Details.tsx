import { measurement, quantity } from "@/lib/format";
import { ExternalLink } from "lucide-react";
import { SiteAdvice } from "@/components/Advice";
import { DataScopeBadge } from "@/components/Controls";
import { Facts } from "@/components/planner/Preview";
import ResponsiveDetailSheet from "@/components/ResponsiveDetailSheet";
import StatusChip from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import type { PlannerStation } from "@/lib/api";
import { formatRupees } from "@/lib/format";
import {
  demandObserved,
  formatMonth,
  rankRationale,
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
  const summary = stationSummary(station);
  return (
    <>
      <section className="rounded-xl border border-[#A5CEB9] bg-[#E3EFE8]/60 p-3.5">
        <p className="text-xs font-medium text-[#134D32]">Live status</p>
        <p className="mt-0.5 text-base font-bold text-[#252925] tabular-nums">
          {summary.availability}
        </p>
        <p className="mt-0.5 text-xs text-[#5C6158] tabular-nums">
          {summary.count} chargers · {summary.connectors} · up to {summary.maxPower} kW
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#252925]">Charger inventory</h3>
        <ul
          aria-label="Charger inventory"
          className="divide-y divide-[#D8D0C0] rounded-xl border border-[#D8D0C0] bg-[#FFFCF6]"
        >
          {station.chargers.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-[#252925]">{c.code}</p>
                <p className="text-xs text-[#5C6158] tabular-nums">
                  {c.charger_type} {quantity(c.power_kw)} kW · {c.connector}
                </p>
              </div>
              <StatusChip status={c.status} />
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {site && (
          <Button
            className="h-auto min-h-11 py-2 whitespace-normal"
            onClick={() => onSelect({ kind: "cell", id: site.h3_index })}
          >
            Show candidate area: {site.label}
          </Button>
        )}
        <a
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[#A13E22] underline-offset-4 hover:underline"
          target="_blank"
          rel="noreferrer"
          href={`https://www.openstreetmap.org/?mlat=${station.lat}&mlon=${station.lng}#map=16/${station.lat}/${station.lng}`}
        >
          <span>Open in OpenStreetMap</span>
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>

      <p className="rounded-lg bg-[#EAE3D3] px-3 py-2 text-xs text-[#5C6158]">
        Planning view only. The station&apos;s operator manages bookings, faults, and chargers.
      </p>
    </>
  );
}

function SiteDetails({
  site,
  rank,
  stations,
  onSelect,
}: {
  site: Site;
  rank: number;
  stations: PlannerStation[];
  onSelect: (selection: Selection) => void;
}) {
  const observed = demandObserved(site);
  const pay = site.payback_assumptions;
  const delay = site.mean_booking_start_delay_minutes;
  return (
    <>
      <section className="space-y-2 rounded-xl border border-[#CEB0CD] bg-[#F3EAF3]/65 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#642962]">
            Why it ranks #{rank}
          </span>
          <span className="rounded-full bg-[#642962] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
            Score {quantity(site.score)} / 100
          </span>
        </div>
        <p className="text-sm text-[#252925]">{rankRationale(site, rank)}</p>
      </section>
      <SiteAdvice site={site} />

      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-[#252925]">Score drivers</h3>
        <table aria-label="Score drivers" className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#D8D0C0] text-xs text-[#5C6158]">
              <th className="py-1.5 font-medium">Driver</th>
              <th className="py-1.5 text-right font-medium">Points</th>
            </tr>
          </thead>
          <tbody>
            {site.score_parts.map((part) => {
              const pct =
                part.max_points > 0 ? Math.min(100, (part.points / part.max_points) * 100) : 0;
              return (
                <tr key={part.key} className="border-b border-[#D8D0C0] last:border-b-0">
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[#252925]">{part.label}</span>
                      {part.sample_input && (
                        <span className="text-xs text-[#8F3F08]">(sample input)</span>
                      )}
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE3D3]">
                      <div
                        className="h-full rounded-full bg-[#642962]"
                        style={{ width: `${part.available ? pct : 0}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2 text-right font-medium text-[#252925] whitespace-nowrap tabular-nums">
                    {part.available
                      ? `${quantity(part.points)} of ${part.max_points}`
                      : "Unavailable"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#252925]">Observed demand &amp; use</h3>
          <span className="text-xs text-[#5C6158] tabular-nums">{windowLabel(site)}</span>
        </div>
        <Facts
          rows={[
            ["Unmet CCS2 requests", observed ? site.unmet_7d : "Unavailable"],
            [
              "CCS2 utilisation",
              site.utilisation_7d_pct === null
                ? "Unavailable"
                : `${measurement(site.utilisation_7d_pct)}%`,
            ],
            [
              "Mean walk-in wait",
              site.mean_walk_in_wait_minutes === null
                ? "Unavailable: none measured"
                : `${quantity(site.mean_walk_in_wait_minutes)} min (${site.measured_walk_ins_7d} measured)`,
            ],
            [
              "Booked-session start delay",
              delay === null ? "Unavailable" : `${quantity(delay)} min`,
            ],
          ]}
        />
        {stations.length === 0 ? (
          <p className="rounded-lg bg-[#EAE3D3] px-3 py-2 text-xs text-[#5C6158]">
            No station within 3 km, so nothing here records demand or use.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2 pt-1">
            {stations.map((s) => (
              <Button
                key={s.id}
                size="sm"
                variant="outline"
                className="h-auto py-1.5 whitespace-normal"
                onClick={() => onSelect({ kind: "station", id: s.id })}
              >
                Counted from {s.name}
              </Button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#252925]">4W registration forecast</h3>
          <DataScopeBadge
            tone={
              site.registration_source === "vahan"
                ? "verified"
                : site.registration_source === "sample"
                  ? "sample"
                  : "unavailable"
            }
          >
            {site.registration_source === "vahan"
              ? "VAHAN"
              : site.registration_source === "sample"
                ? "Simulated"
                : "Unavailable"}
          </DataScopeBadge>
        </div>
        <p className="text-sm text-[#252925]">
          {site.projected_4w_growth_pct === null
            ? "No full-year comparison available for this area."
            : `${measurement(site.projected_4w_growth_pct)}% projected 4W registration growth over the next 12 months. Source: ${sourceLabel(site.registration_source)} registrations, MH12 and MH14 combined${site.registration_through ? `, through ${formatMonth(site.registration_through)}` : ""}. It describes both RTOs together, not this cell.`}
        </p>
      </section>

      <section className="space-y-1.5 rounded-xl border border-[#D8D0C0] bg-[#EAE3D3]/60 p-3.5">
        <h3 className="text-sm font-semibold text-[#252925] tabular-nums">
          Planning scenario · {site.charger_count} × {quantity(site.power_kw)} kW CCS2
        </h3>
        <p className="text-sm text-[#5C6158] tabular-nums">
          {observed
            ? "The pilot models two bays from two or more unmet requests in seven days, otherwise one."
            : "Demand is unmeasured. Survey the site before sizing capacity."}{" "}
          Illustrative payback {site.payback_years_low}–{site.payback_years_high} years per bay,
          assuming {formatRupees(pay.capex_inr_per_bay)} capital cost,{" "}
          {formatRupees(pay.margin_inr_per_kwh)} net margin per kWh and {pay.kwh_per_bay_day_low}–
          {pay.kwh_per_bay_day_high} kWh sold per bay per day.
        </p>
      </section>
    </>
  );
}

/** Opens over the planner, keeping map zoom, position, filters, and selection intact. */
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
  const rank = site ? sites.findIndex((s) => s.h3_index === site.h3_index) + 1 : 0;
  return (
    <ResponsiveDetailSheet
      open={open && Boolean(station || site)}
      onClose={onClose}
      title={station?.name ?? site?.label ?? "Details"}
      description={
        station ? station.address : `Candidate site · ${site?.district ?? "district unavailable"}`
      }
      backLabel="Back to map"
    >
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
          rank={rank || 1}
          stations={stations.filter((s) => site.station_ids.includes(s.id))}
          onSelect={onSelect}
        />
      )}
    </ResponsiveDetailSheet>
  );
}
