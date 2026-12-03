import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";
import { formatDay, formatRange, formatTime, words } from "@/lib/format";

export default function UnmetList({ data }: { data: Dashboard }) {
  return (
    <section className="grid content-start gap-2 rounded-xl border p-4">
      <h2 className="text-lg">Unmet requests</h2>
      <p className="text-xs text-muted-foreground">Drivers turned away in the last 7 days</p>
      {data.unmet.length === 0 ? (
        <EmptyState>No unmet requests. Everyone who asked got a slot.</EmptyState>
      ) : (
        <ul aria-label="Unmet requests" className="max-h-96 divide-y overflow-y-auto">
          {data.unmet.map((u) => (
            <li key={u.id} className="py-2 text-sm">
              <p className="font-medium">
                Wanted {formatDay(u.slot_start)}, {formatRange(u.slot_start, u.slot_end)}
              </p>
              <p>
                {u.connector} · {words(u.reason)}
              </p>
              <p className="text-xs text-muted-foreground">
                Asked at {formatTime(u.created_at)}
                {u.suggested_station_name && ` · sent to ${u.suggested_station_name}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
