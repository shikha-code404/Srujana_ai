import { measurement, quantity } from "@/lib/format";
import type { Dashboard } from "@/lib/api";
import { formatDay, formatRupees } from "@/lib/format";

const hourLabel = (hour: number) => String(hour).padStart(2, "0") + ":00";
const dayLabel = (day: string) => formatDay(day + "T00:00:00+05:30");

function Usage({ data, count }: { data: Dashboard; count: number }) {
  if (!count || !data.bay_usage) return null;
  const bays = data.bay_usage
    .map((row) => {
      const bay = data.chargers.find((c) => c.id === row.charger_id)!;
      return {
        ...row,
        code: bay.code,
        type: `${quantity(bay.power_kw)} kW ${bay.charger_type} · ${bay.connector}`,
      };
    })
    .sort((a, b) => b.sessions - a.sessions || a.code.localeCompare(b.code));
  const types = new Map<string, number>();
  for (const bay of bays) types.set(bay.type, (types.get(bay.type) ?? 0) + bay.sessions);
  const top = Math.max(...types.values());
  const hours = data.occupancy_by_hour;
  const peak = Math.max(...hours);
  const hour = hours.indexOf(peak);
  const range = (h: number) => hourLabel(h) + "–" + hourLabel(h + 1);
  const leaders = bays.filter((b) => b.sessions === bays[0].sessions);
  return (
    <div className="grid min-w-0 gap-4">
      <dl className="grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted-ink">Most used bay</dt>
          <dd className="font-semibold text-pine">{leaders.map((b) => b.code).join(", ")}</dd>
          <dd className="text-sm">
            {leaders[0].sessions} sessions{leaders.length > 1 ? " each" : ""}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-ink">
            {types.size === 1 ? "Only charger type" : "Most used charger type"}
          </dt>
          <dd className="font-semibold text-pine">
            {[...types]
              .filter(([, n]) => n === top)
              .map(([name]) => name)
              .join(", ")}
          </dd>
          <dd className="text-sm">
            {top} sessions{[...types.values()].filter((n) => n === top).length > 1 ? " each" : ""} ·{" "}
            {measurement((top / count) * 100)}%
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-ink">Busiest hour · IST</dt>
          <dd className="font-semibold text-pine">{peak ? range(hour) : "No charging time"}</dd>
          <dd className="text-sm">{peak.toFixed(2)}% of bay time in use</dd>
        </div>
      </dl>
      <figure className="min-w-0 rounded-2xl border border-warm-border p-4">
        <figcaption className="font-semibold text-pine">Average occupancy by hour</figcaption>
        <div className="mt-3 flex h-20 items-end gap-1 border-b border-warm-border" aria-hidden>
          {hours.map((rate, i) => (
            <div
              key={i}
              title={range(i) + " · " + rate.toFixed(2) + "%"}
              className={`flex-1 rounded-t-sm ${peak === rate ? "bg-burnt" : "bg-pine/70"}`}
              style={{ height: rate + "%" }}
            />
          ))}
        </div>
        <div className="flex justify-between pt-1 text-xs tabular-nums text-muted-ink">
          {[0, 6, 12, 18, 24].map((h) => (
            <span key={h}>{hourLabel(h)}</span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-ink">
          Based on minutes spent charging in completed sessions across all bays. Today contributes
          only elapsed time.
        </p>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-burnt">Hourly percentages</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-3">
            {hours.map((rate, i) => (
              <li key={i}>
                {range(i)} · {rate.toFixed(2)}%
              </li>
            ))}
          </ul>
        </details>
      </figure>
      <div>
        <h3 className="font-semibold text-pine">Usage by bay</h3>
        {bays.map((b) => (
          <div
            key={b.code}
            className="mt-2 grid items-center gap-1 border-t border-warm-border pt-2 text-sm sm:grid-cols-2"
          >
            <span>
              <strong>{b.code}</strong> · {b.type}
            </span>
            <span className="tabular-nums sm:text-right">
              {b.sessions} sessions · {(b.minutes / 60).toFixed(2)} h · {formatRupees(b.revenue)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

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
          {data.simulated_sessions > 0 && (
            <strong className="block text-burnt">
              Demo history includes {data.simulated_sessions} simulated sessions and sample demand.
            </strong>
          )}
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
      <Usage data={data} count={totals.sessions} />
      {outlook ? (
        <div className="rounded-2xl bg-pine p-4 text-paper">
          <p className="font-semibold">
            {dayLabel(outlook.day)} · busiest expected hour {hourLabel(outlook.peak_hour)}–
            {hourLabel(outlook.peak_hour + 1)} IST
          </p>
          <p className="mt-1 text-sm">
            {outlook.expected_utilisation_pct.toFixed(2)}% average utilisation at that hour ·{" "}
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
