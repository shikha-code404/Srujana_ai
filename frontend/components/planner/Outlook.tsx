import { Facts } from "@/components/planner/Preview";
import type { ForecastSeries } from "@/lib/api";
import { formatMonth } from "@/lib/planner";

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** The Pune four-wheeler outlook, at the only granularity the data supports. */
export default function Outlook({ series }: { series: ForecastSeries | undefined }) {
  if (!series) {
    return (
      <section aria-label="Pune 4W outlook" className="rounded-xl border p-4 text-sm">
        Pune 4W registration outlook unavailable.
      </section>
    );
  }
  const past = total(series.history.slice(-12).map((p) => p.count));
  const next = total(series.forecast.slice(0, 12).map((p) => p.predicted));
  const through = series.history.at(-1);
  const available = series.forecast.length >= 12 && past > 0;
  return (
    <section aria-label="Pune 4W outlook" className="space-y-2 rounded-xl border p-4">
      <h3 className="text-base">Pune 4W registration outlook</h3>
      <Facts
        rows={[
          ["Last 12 months", past.toLocaleString("en-IN")],
          ["Next 12 months", available ? next.toLocaleString("en-IN") : "Unavailable"],
          ["Change", available ? `${((next / past - 1) * 100).toFixed(1)}%` : "Unavailable"],
        ]}
      />
      <p className="text-xs text-muted-foreground">
        {series.sample ? "Simulated" : "VAHAN"} registrations, MH12 and MH14 combined
        {through && `, through ${formatMonth(through.month)}`}. Not broken down by map cell.
      </p>
    </section>
  );
}
