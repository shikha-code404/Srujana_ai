import Link from "next/link";
import type { StationSummary } from "@/lib/api";

export default function StationList({ stations }: { stations: StationSummary[] }) {
  return (
    <ul className="grid gap-3">
      {stations.map((s) => (
        <li key={s.id}>
          <Link
            href={`/owner/stations/${s.id}`}
            className="flex items-center justify-between gap-3 rounded-xl border p-4 hover:border-foreground"
          >
            <span className="min-w-0">
              <span className="block font-heading font-bold">{s.name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {s.distance_km != null
                  ? `${s.distance_km.toFixed(1)} km away`
                  : s.corridor_km != null
                    ? `km ${s.corridor_km} from Pune`
                    : s.address}
              </span>
            </span>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
                s.free_charger_count > 0 ? "bg-mint text-mint-ink" : "bg-muted"
              }`}
            >
              {s.free_charger_count}/{s.charger_count} free
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
