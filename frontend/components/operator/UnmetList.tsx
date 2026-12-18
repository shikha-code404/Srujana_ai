import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";

const REASON = {
  distance: "Alternative too far",
  capacity: "Insufficient charging capacity",
  all_full: "All compatible bays busy",
  none_compatible: "No compatible connector",
  charger_faulty: "Charger unavailable",
};

export default function UnmetList({ data }: { data: Dashboard }) {
  const total = data.kpis.unmet_7d;
  const leading = [...data.unmet].sort((a, b) => b.requests - a.requests)[0];
  const busiest = [...data.unmet_by_hour]
    .filter((hour) => hour.requests > 0)
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 3);
  return (
    <section className="grid content-start gap-4 rounded-3xl border border-warm-border bg-paper p-5">
      <div className="border-b pb-3">
        <h2 className="font-serif text-3xl font-normal text-pine">Unmet requests</h2>
        <p className="text-sm text-muted-foreground">{total} unique requests in the last 7 days</p>
      </div>
      {leading && (
        <p className="rounded-2xl bg-limestone p-3 text-sm text-pine">
          <strong>
            {leading.connector} · {leading.requests} of {total}
          </strong>
          <br />
          {leading.reason === "charger_faulty"
            ? "Review outages before adding chargers."
            : leading.reason === "none_compatible"
              ? "Check connector compatibility before increasing capacity."
              : "Compare the busiest requested hours with scheduled occupancy."}
        </p>
      )}
      {data.expansion.suggested && (
        <div className="rounded-lg border bg-muted p-3">
          <p className="font-semibold">Review capacity and connector mix</p>
          <p className="text-sm text-muted-foreground">{data.expansion.reason}</p>
        </div>
      )}
      {total === 0 ? (
        <EmptyState>No unmet requests recorded in the last 7 days.</EmptyState>
      ) : (
        <>
          <ul aria-label="Unmet requests" className="space-y-3">
            {data.unmet.map((row) => (
              <li key={`${row.connector}-${row.reason}`}>
                <div className="flex justify-between gap-3 text-sm">
                  <span>
                    {row.connector} · {REASON[row.reason]}
                  </span>
                  <strong>{row.requests}</strong>
                </div>
                <div aria-hidden className="mt-1 h-1.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(row.requests / total) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t pt-3">
            <h3 className="text-sm font-semibold">Most requested hours without a bay (IST)</h3>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {busiest.map((hour) => (
                <li key={hour.hour}>
                  {String(hour.hour).padStart(2, "0")}:00 · {hour.requests} requests
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
