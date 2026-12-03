"use client";

import { CheckCircle2, MapPin, Zap } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";
import { formatRupees } from "@/lib/format";

export default function HomeDriverPreview() {
  const { data } = useAsync("home-driver-preview", async () => {
    const list = await unwrap(
      api.GET("/api/v1/stations", { params: { query: { corridor: "pune-mumbai" } } }),
    );
    const target = list.find((s) => s.name.toLowerCase().includes("lonavala")) ?? list[0];
    if (!target) return null;
    const detail = await unwrap(
      api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: target.id } } }),
    );
    return detail;
  });

  const prices = data?.chargers.map((c) => c.price_per_kwh) ?? [];
  const minTariff = prices.length ? Math.min(...prices) : null;
  const maxPower = data?.chargers.length ? Math.max(...data.chargers.map((c) => c.power_kw)) : null;
  const connectors = data?.chargers.length
    ? [...new Set(data.chargers.map((c) => c.connector))].join(" · ")
    : "CCS2";
  const isLive = Boolean(data);

  return (
    <div className="rounded-xl border border-[#D8D0C0] bg-[#F4F0E7]/85 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C6158]">
          <MapPin className="size-3.5 text-[#A13E22]" aria-hidden />
          <span>{isLive ? "Live corridor station" : "Illustrative preview"}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#A5CEB9] bg-[#E3EFE8] px-2.5 py-0.5 text-xs font-semibold text-[#134D32] tabular-nums">
          <CheckCircle2 className="size-3" aria-hidden />
          {data ? `${data.free_charger_count}/${data.charger_count} available` : "2/2 available"}
        </span>
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-heading text-[16px] font-bold text-[#252925]">
            {data?.name ?? "Lonavala food plaza"}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#5C6158] tabular-nums">
            {data?.corridor_km != null ? `km ${data.corridor_km} from Pune` : "km 65 from Pune"} ·{" "}
            {connectors} · {maxPower ?? 60} kW
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="inline-flex items-center gap-1 text-sm font-bold text-[#252925]">
            <Zap className="size-3.5 text-[#1B6B46]" aria-hidden />
            {minTariff !== null ? `${formatRupees(minTariff)}/kWh` : "₹22/kWh"}
          </p>
          <p className="text-[11px] text-[#5C6158]">30-min reserve</p>
        </div>
      </div>
    </div>
  );
}
