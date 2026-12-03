import { AlertCircle } from "lucide-react";
import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";
import { formatDay, formatRange, formatTime, words } from "@/lib/format";

export default function UnmetList({ data }: { data: Dashboard }) {
  return (
    <section className="grid content-start gap-3 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D8D0C0] pb-3">
        <div>
          <h2 className="text-lg font-bold text-[#252925]">Unmet requests</h2>
          <p className="text-xs text-[#5C6158]">
            Drivers turned away in the last 7 days · feeds planner demand
          </p>
        </div>
        <span className="rounded-full border border-[#E6BE94] bg-[#FAF0E1] px-2.5 py-0.5 text-xs font-semibold text-[#8F3F08] tabular-nums">
          {data.unmet.length} recorded
        </span>
      </div>

      {data.expansion.suggested && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#A5CEB9] bg-[#E3EFE8] p-3.5 text-[#134D32]"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-heading text-base font-bold">Add 2 more DC chargers</p>
            <p className="text-sm">{data.expansion.reason}</p>
          </div>
        </div>
      )}

      {data.unmet.length === 0 ? (
        <EmptyState>No unmet requests. Everyone who asked got a slot.</EmptyState>
      ) : (
        <ul
          aria-label="Unmet requests"
          className="max-h-80 divide-y divide-[#D8D0C0] overflow-y-auto pr-1"
        >
          {data.unmet.map((u) => (
            <li key={u.id} className="py-2.5 text-sm tabular-nums">
              <p className="font-semibold text-[#252925]">
                Wanted {formatDay(u.slot_start)}, {formatRange(u.slot_start, u.slot_end)} IST
              </p>
              <p className="text-[#252925]">
                {u.connector} · {words(u.reason)}
              </p>
              <p className="text-xs text-[#5C6158]">
                Asked at {formatTime(u.created_at)} IST
                {u.suggested_station_name && ` · sent to ${u.suggested_station_name}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
