import type { Dashboard } from "@/lib/api";
import { formatRupees, formatTime } from "@/lib/format";

export default function KpiRow({ data }: { data: Dashboard }) {
  const k = data.kpis;
  const tiles = [
    { label: "Utilisation today", value: `${k.utilisation_pct}%`, note: "so far, all chargers" },
    { label: "Revenue today", value: formatRupees(k.revenue), note: "sample data" },
    { label: "Unmet requests", value: String(k.unmet_7d), note: "last 7 days" },
    {
      label: "Average walk-in wait",
      value: k.mean_walk_in_wait_minutes === null ? "—" : `${k.mean_walk_in_wait_minutes} min`,
      note: k.measured_walk_ins_7d
        ? `${k.measured_walk_ins_7d} measured in 7 days`
        : "No measured waits yet",
    },
    {
      label: "Peak half-hour",
      value: `${k.peak_occupancy_pct}%`,
      note: k.peak_at ? `at ${formatTime(k.peak_at)}, incl. bookings` : "nothing yet today",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border p-3 sm:p-4">
          <dt className="text-xs text-muted-foreground sm:text-sm">{t.label}</dt>
          <dd className="font-heading text-2xl font-bold sm:text-3xl">{t.value}</dd>
          <dd className="text-xs text-muted-foreground">{t.note}</dd>
        </div>
      ))}
    </dl>
  );
}
