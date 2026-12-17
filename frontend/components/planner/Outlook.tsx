import { DataScopeBadge } from "@/components/Controls";
import { Facts } from "@/components/planner/Preview";
import type { ForecastSeries } from "@/lib/api";
import { formatMonth } from "@/lib/planner";

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** The Pune four-wheeler outlook, at the only granularity the data supports. */
export default function Outlook({
  series,
  onJumpToChart,
}: {
  series: ForecastSeries | undefined;
  onJumpToChart?: () => void;
}) {
  if (!series) {
    return (
      <section
        aria-label="Registration outlook"
        className="rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-3.5 text-sm"
      >
        <p className="font-medium text-[#5C6158]">Registration outlook unavailable.</p>
      </section>
    );
  }
  const past = total(series.history.slice(-12).map((p) => p.count));
  const next = total(series.forecast.slice(0, 12).map((p) => p.predicted));
  const through = series.history.at(-1);
  const available = series.history.length >= 12 && series.forecast.length >= 12 && past > 0;
  return (
    <section
      aria-label="Registration outlook"
      className="space-y-2.5 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#252925]">
          {series.district} {series.vehicle_class} registration outlook
        </h3>
        <DataScopeBadge tone={series.sample ? "sample" : "verified"}>
          {series.sample ? "Simulated" : "VAHAN MH12+MH14"}
        </DataScopeBadge>
      </div>
      <Facts
        rows={[
          [
            "Last 12 months",
            <span key="past" className="font-semibold tabular-nums">
              {series.history.length >= 12 ? past.toLocaleString("en-IN") : "Unavailable"}
            </span>,
          ],
          [
            "Next 12 months",
            <span key="next" className="font-semibold tabular-nums">
              {available ? next.toLocaleString("en-IN") : "Unavailable"}
            </span>,
          ],
          [
            "Projected change",
            <span key="chg" className="font-semibold text-[#1B6B46] tabular-nums">
              {available ? `${((next / past - 1) * 100).toFixed(1)}%` : "Unavailable"}
            </span>,
          ],
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6158]">
        <span>
          MH12 &amp; MH14 combined{through ? ` through ${formatMonth(through.month)}` : ""}. Not per
          cell.
        </span>
        {onJumpToChart && (
          <button
            type="button"
            onClick={onJumpToChart}
            className="font-semibold text-[#A13E22] underline-offset-4 hover:underline"
          >
            Full chart ↓
          </button>
        )}
      </div>
    </section>
  );
}
