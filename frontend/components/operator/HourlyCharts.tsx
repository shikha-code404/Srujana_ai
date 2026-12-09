"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";
import { formatRupees } from "@/lib/format";

type Row = { label: string; utilisation: number; revenue: number; scheduled: number };
const AXIS = { fontSize: 11, fill: "#5C6158" };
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
  field: "utilisation" | "revenue" | "scheduled";
  color: string;
  format: (value: number) => string;
  max?: number;
}) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium text-[#252925]">{title}</figcaption>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            barCategoryGap={2}
          >
            <CartesianGrid vertical={false} stroke="#D8D0C0" />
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
              cursor={{ fill: "#EAE3D3" }}
              contentStyle={{
                backgroundColor: "#FFFCF6",
                borderColor: "#D8D0C0",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              formatter={(value) => [format(Number(value)), title]}
              itemStyle={{ color: "#252925" }}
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
    scheduled: h.scheduled_pct,
  }));
  const active = rows.filter((r) => r.utilisation > 0 || r.revenue > 0 || r.scheduled > 0);
  return (
    <section className="grid content-start gap-3 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5">
      <div className="border-b border-[#D8D0C0] pb-3">
        <h2 className="text-lg font-bold text-[#252925]">Today by hour</h2>
        <p className="text-xs text-[#5C6158]">
          Scheduled capacity, actual charging and revenue (IST)
        </p>
      </div>
      {active.length === 0 ? (
        <EmptyState>No charging sessions or bookings today.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Chart
              title="Scheduled occupancy (%)"
              rows={rows}
              field="scheduled"
              color="#8F3F08"
              format={(v) => `${v}%`}
              max={100}
            />
            <Chart
              title="Utilisation (%)"
              rows={rows}
              field="utilisation"
              color="#1E2C26"
              format={(v) => `${v}%`}
              max={100}
            />
            <Chart
              title="Revenue (₹)"
              rows={rows}
              field="revenue"
              color="#A13E22"
              format={formatRupees}
            />
          </div>
          <details className="text-sm">
            <summary className="min-h-9 cursor-pointer font-medium text-[#A13E22]">
              Show as table
            </summary>
            <table className="mt-2 w-full text-left tabular-nums">
              <thead>
                <tr className="border-b border-[#D8D0C0] text-xs text-[#5C6158]">
                  <th className="py-1.5">Hour</th>
                  <th>Utilisation</th>
                  <th>Scheduled</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {active.map((r) => (
                  <tr key={r.label} className="border-b border-[#D8D0C0] last:border-b-0">
                    <td className="py-1.5 text-[#252925]">{r.label}</td>
                    <td className="text-[#252925]">{r.utilisation}%</td>
                    <td className="text-[#252925]">{r.scheduled}%</td>
                    <td className="text-[#252925]">{formatRupees(r.revenue)}</td>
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
