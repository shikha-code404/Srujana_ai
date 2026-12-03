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
    >
      <div className="h-72 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ right: 10, left: 0, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" minTickGap={38} fontSize={11} />
            <YAxis allowDecimals={false} width={42} fontSize={11} />
            <Tooltip />
            <Legend />
            <Line
              dataKey="registrations"
              name="Registrations"
              stroke="#0f766e"
              strokeWidth={2}
              dot={false}
            />
            <Line
              dataKey="projection"
              name="Forecast"
              stroke="#4338ca"
              strokeWidth={2}
              dot={false}
            />
            <Line
              dataKey="low"
              name="Lower range"
              stroke="#645ace"
              strokeDasharray="4 4"
              dot={false}
            />
            <Line
              dataKey="high"
              name="Upper range"
              stroke="#645ace"
              strokeDasharray="4 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-sm text-muted-foreground">
        {series.forecast.length === 0 &&
          "At least two years of regular monthly data are needed for a forecast. "}
        {series.backtest_mae === null
          ? "2025 registration backtest unavailable."
          : `2025 ${series.sample ? "sample " : ""}backtest: mean absolute error ${series.backtest_mae} registrations per month, versus ${series.seasonal_naive_mae} using the previous year's count.`}
      </figcaption>
    </figure>
  );
}
