"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";
import { formatRupees } from "@/lib/format";

type Row = { label: string; utilisation: number; revenue: number };
const AXIS = { fontSize: 11, fill: "#5c6368" };
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

// Two measures on different scales get two charts, never a second y-axis.
function Chart({
  title,
  rows,
  field,
  color,
  format,
  max,
}: {
  title: string;
  rows: Row[];
  field: "utilisation" | "revenue";
  color: string;
  format: (value: number) => string;
  max?: number;
}) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium">{title}</figcaption>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            barCategoryGap={2}
          >
            <CartesianGrid vertical={false} stroke="#e5e7e9" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} interval={5} />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={44}
              domain={[0, max ?? "auto"]}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "#f2f4f5" }}
              formatter={(value) => [format(Number(value)), title]}
              itemStyle={{ color: "#101214" }}
            />
            <Bar dataKey={field} fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export default function HourlyCharts({ data }: { data: Dashboard }) {
  const rows: Row[] = data.hourly.map((h) => ({
    label: hourLabel(h.hour),
    utilisation: h.utilisation_pct,
    revenue: h.revenue,
  }));
  const active = rows.filter((r) => r.utilisation > 0 || r.revenue > 0);
  return (
    <section className="grid gap-3 rounded-xl border p-4">
      <h2 className="text-lg">Today by hour</h2>
      {active.length === 0 ? (
        <EmptyState>No charging yet today.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Chart
              title="Utilisation (%)"
              rows={rows}
              field="utilisation"
              color="#101214"
              format={(v) => `${v}%`}
              max={100}
            />
            <Chart
              title="Revenue (₹)"
              rows={rows}
              field="revenue"
              color="#1f9d63"
              format={formatRupees}
            />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer">Show as table</summary>
            <table className="mt-2 w-full text-left">
              <thead>
                <tr className="border-b">
                  <th className="py-1">Hour</th>
                  <th>Utilisation</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {active.map((r) => (
                  <tr key={r.label} className="border-b">
                    <td className="py-1">{r.label}</td>
                    <td>{r.utilisation}%</td>
                    <td>{formatRupees(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
