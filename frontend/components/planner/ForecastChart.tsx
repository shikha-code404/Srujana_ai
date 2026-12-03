"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ForecastSeries } from "@/lib/api";

export default function ForecastChart({ series }: { series: ForecastSeries }) {
  const recentHistory = series.history.slice(-36);
  const latest = recentHistory.at(-1);
  const data = [
    ...recentHistory.map((point) => ({
      month: point.month.slice(0, 7),
      registrations: point.count,
      projection: point === latest && series.forecast.length ? point.count : undefined,
    })),
    ...series.forecast.map((point) => ({
      month: point.month.slice(0, 7),
      projection: point.predicted,
      low: point.lower,
      high: point.upper,
    })),
  ];

  return (
    <figure
      aria-label={`${series.district} ${series.vehicle_class} monthly registrations and forecast`}
      className="space-y-3"
    >
      <div className="h-72 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ right: 12, left: 0, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#D8D0C0" />
            <XAxis
              dataKey="month"
              minTickGap={38}
              fontSize={11}
              tick={{ fill: "#5C6158" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              width={48}
              fontSize={11}
              tick={{ fill: "#5C6158" }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFCF6",
                borderColor: "#D8D0C0",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Line
              dataKey="registrations"
              name="Observed registrations"
              stroke="#1E2C26"
              strokeWidth={2.25}
              dot={false}
            />
            <Line
              dataKey="projection"
              name="Forecast"
              stroke="#A13E22"
              strokeWidth={2.25}
              dot={false}
            />
            <Line
              dataKey="low"
              name="Lower range"
              stroke="#642962"
              strokeDasharray="4 4"
              dot={false}
            />
            <Line
              dataKey="high"
              name="Upper range"
              stroke="#642962"
              strokeDasharray="4 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="rounded-lg bg-[#EAE3D3] px-3 py-2 text-xs text-[#5C6158] tabular-nums sm:text-sm">
        {series.forecast.length === 0 &&
          "At least two years of regular monthly data are needed for a forecast. "}
        {series.backtest_mae === null
          ? "2025 registration backtest unavailable."
          : `2025 ${series.sample ? "sample " : ""}backtest: mean absolute error ${series.backtest_mae} registrations/month, versus ${series.seasonal_naive_mae} using the previous year's count.`}
      </figcaption>
    </figure>
  );
}
