import type { Dashboard } from "@/lib/api";
import { formatDay, formatRupees } from "@/lib/format";

const hourLabel = (hour: number) => String(hour).padStart(2, "0") + ":00";
const dayLabel = (day: string) => formatDay(day + "T00:00:00+05:30");

export default function StationTrends({ data }: { data: Dashboard }) {
  const { history, outlook } = data;
  const totals = history.reduce(
    (sum, row) => ({
      revenue: sum.revenue + row.revenue,
      sessions: sum.sessions + row.completed_sessions,
      unmet: sum.unmet + row.unmet_requests,
    }),
    { revenue: 0, sessions: 0, unmet: 0 },
  );

  return (
    <section
      aria-labelledby="station-outlook"
      className="grid gap-4 rounded-3xl border border-warm-border bg-paper p-4 sm:p-6"
    >
      <div>
        <h2 id="station-outlook" className="font-serif text-3xl font-normal text-pine">
          Station outlook
        </h2>
        <p className="text-sm text-muted-ink">
          14 calendar days through today, in IST. Today is partial.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-limestone p-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted-ink">Charging revenue</dt>
          <dd className="font-serif text-2xl">{formatRupees(totals.revenue)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-ink">Completed sessions</dt>
          <dd className="font-serif text-2xl">{totals.sessions}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-ink">Unmet requests</dt>
          <dd className="font-serif text-2xl">{totals.unmet}</dd>
        </div>
      </dl>
      {outlook ? (
        <div className="rounded-2xl bg-pine p-4 text-paper">
          <p className="font-semibold">
            {dayLabel(outlook.day)} · busiest expected hour {hourLabel(outlook.peak_hour)}–
            {hourLabel(outlook.peak_hour + 1)} IST
          </p>
          <p className="mt-1 text-sm">
            {outlook.expected_utilisation_pct}% average utilisation at that hour ·{" "}
            {formatRupees(outlook.average_daily_revenue)} typical daily revenue
          </p>
          <p className="mt-1 text-xs text-paper/80">
            Based on {outlook.comparison_days} prior{" "}
            {[0, 6].includes(new Date(outlook.day + "T00:00:00Z").getUTCDay())
              ? "weekend"
              : "weekday"}
            s with completed sessions. Compare the peak with the most requested hours below before
            changing capacity.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-ink">
          Tomorrow’s estimate needs two comparable weekdays or weekend days with completed sessions.
        </p>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-burnt">
          Daily revenue and demand
        </summary>
        <table className="w-full text-right text-xs tabular-nums sm:text-sm">
          <thead className="text-muted-ink">
            <tr>
              <th className="py-2 text-left" scope="col">
                Date
              </th>
              <th scope="col">Sessions</th>
              <th scope="col">Revenue</th>
              <th scope="col">Unmet</th>
            </tr>
          </thead>
          <tbody>
            {[...history].reverse().map((row) => (
              <tr key={row.day} className="border-t border-warm-border">
                <th scope="row" className="py-2 text-left font-medium">
                  {dayLabel(row.day)}
                </th>
                <td>{row.completed_sessions}</td>
                <td>{formatRupees(row.revenue)}</td>
                <td>{row.unmet_requests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
