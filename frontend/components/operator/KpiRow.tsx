import type { Dashboard } from "@/lib/api";
import { formatRupees, formatTime } from "@/lib/format";

export default function KpiRow({ data }: { data: Dashboard }) {
  const k = data.kpis;
  const tiles = [
    { label: "Utilisation today", value: `${k.utilisation_pct}%`, note: "so far, all chargers" },
    { label: "Revenue today", value: formatRupees(k.revenue), note: "pilot tariffs" },
    { label: "Unmet requests", value: String(k.unmet_7d), note: "last 7 days" },
    {
      label: "Average walk-in wait",
      value: k.mean_walk_in_wait_minutes === null ? "—" : `${k.mean_walk_in_wait_minutes} min`,
      note: k.measured_walk_ins_7d
        ? `${k.measured_walk_ins_7d} measured in 7 days`
        : "No measured waits yet",
    },
    {
      label: "Peak scheduled occupancy",
      value: `${k.peak_occupancy_pct}%`,
      note: k.peak_at ? `at ${formatTime(k.peak_at)} IST` : "nothing yet today",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-3.5">
          <dt className="text-xs font-medium text-[#5C6158]">{t.label}</dt>
          <dd className="mt-1 font-heading text-2xl font-bold text-[#252925] tabular-nums">
            {t.value}
          </dd>
          <dd className="mt-0.5 text-xs text-[#5C6158] tabular-nums">{t.note}</dd>
        </div>
      ))}
    </dl>
  );
}
