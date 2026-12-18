"use client";
import { measurement } from "@/lib/format";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/States";
import type { Dashboard } from "@/lib/api";
import { formatRupees } from "@/lib/format";

type Row = { label: string; utilisation: number; revenue: number; scheduled: number };
const AXIS = { fontSize: 11, fill: "#5C6158" };
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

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
            <XAxis dataKey="label" tick={AXIS} tickLine={false} minTickGap={12} />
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
  const [field, setField] = useState<"scheduled" | "utilisation" | "revenue">("scheduled");
  const hour = Math.floor((Date.parse(data.now) - Date.parse(data.day_start)) / 3600000);
  const rows: Row[] = data.hourly.map((h) => ({
    label: hourLabel(h.hour),
    utilisation: h.utilisation_pct,
    revenue: h.revenue,
    scheduled: h.scheduled_pct,
  }));
  const active = rows.filter((r) => r.utilisation > 0 || r.revenue > 0 || r.scheduled > 0);
  return (
    <section className="grid content-start gap-3 rounded-3xl border border-warm-border bg-paper p-4 sm:p-5">
      <div className="border-b border-[#D8D0C0] pb-3">
        <h2 className="font-serif text-3xl font-normal text-pine">Today by hour</h2>
        <p className="text-xs text-[#5C6158]">
          Scheduled capacity, actual charging and revenue (IST)
        </p>
      </div>
      {active.length === 0 ? (
        <EmptyState>No charging sessions or bookings today.</EmptyState>
      ) : (
        <>
          <div role="group" aria-label="Hourly metric" className="flex flex-wrap gap-1">
            {(["scheduled", "utilisation", "revenue"] as const).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === field}
                onClick={() => setField(key)}
                className="rounded-full px-3 py-2 text-sm font-semibold capitalize hover:bg-limestone aria-pressed:bg-pine aria-pressed:text-paper"
              >
                {key}
              </button>
            ))}
          </div>
          <Chart
            title={
              field === "scheduled"
                ? "Booked or in use · full day (%)"
                : field === "utilisation"
                  ? "Charging time so far (%)"
                  : "Revenue so far (₹)"
            }
            rows={field === "scheduled" ? rows : rows.slice(0, hour + 1)}
            field={field}
            color={field === "utilisation" ? "#1E2C26" : "#A13E22"}
            format={field === "revenue" ? formatRupees : (v) => measurement(v) + "%"}
            max={field === "revenue" ? undefined : 100}
          />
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
                    <td className="text-[#252925]">
                      {r.label > hourLabel(hour) ? "—" : measurement(r.utilisation) + "%"}
                    </td>
                    <td className="text-[#252925]">{measurement(r.scheduled)}%</td>
                    <td className="text-[#252925]">
                      {r.label > hourLabel(hour) ? "—" : formatRupees(r.revenue)}
                    </td>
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
