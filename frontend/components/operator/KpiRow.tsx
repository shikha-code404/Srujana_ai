import type { Dashboard } from "@/lib/api";
import { formatRupees, formatTime } from "@/lib/format";
import { Banknote, Clock3, Gauge, CalendarClock, CircleAlert } from "lucide-react";

export default function KpiRow({ data }: { data: Dashboard }) {
  const k = data.kpis;
  const tiles = [
    {
      label: "Revenue today",
      value: formatRupees(k.revenue),
      icon: Banknote,
      note: "Pilot tariffs",
    },
    {
      label: "Utilisation today",
      value: k.utilisation_pct.toFixed(2) + "%",
      icon: Gauge,
      rate: k.utilisation_pct,
    },
    {
      label: "Peak occupancy",
      value: k.peak_occupancy_pct.toFixed(2) + "%",
      icon: CalendarClock,
      rate: k.peak_occupancy_pct,
      note: k.peak_at ? "Scheduled at " + formatTime(k.peak_at) + " IST" : "No bookings today",
    },
    {
      label: "Unmet requests",
      value: String(k.unmet_7d),
      icon: CircleAlert,
      note: "Unique in 7 days",
    },
    {
      label: "Avg. walk-in wait",
      value:
        k.mean_walk_in_wait_minutes === null
          ? "—"
          : k.mean_walk_in_wait_minutes.toFixed(2) + " min",
      icon: Clock3,
      note: k.measured_walk_ins_7d
        ? k.measured_walk_ins_7d + " measured in 7 days"
        : "No measured waits",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-warm-border py-5 tabular-nums sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map(({ label, value, icon: Icon, note, rate }, i) => (
        <div key={label} className={i === 0 ? "col-span-2 sm:col-span-1" : ""}>
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-ink">
            <Icon aria-hidden className="size-4 text-burnt" />
            {label}
          </dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight text-pine">{value}</dd>
          {rate !== undefined && (
            <dd
              aria-hidden
              className="my-1.5 h-1 max-w-40 overflow-hidden rounded-full bg-limestone"
            >
              <div className="h-full rounded-full bg-pine" style={{ width: rate + "%" }} />
            </dd>
          )}
          {note && <dd className="mt-1 text-xs text-muted-ink">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
