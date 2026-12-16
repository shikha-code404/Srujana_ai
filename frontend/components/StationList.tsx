"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CheckCircle2, ChevronRight, Clock } from "lucide-react";
import type { Connector, StationSummary } from "@/lib/api";
import { stationHref } from "@/lib/routes";

export default function StationList({
  stations,
  connectorFilter,
  minPowerFilter,
  selectedId,
  returnQuery,
  onSelect,
}: {
  stations: StationSummary[];
  connectorFilter?: Connector | "";
  minPowerFilter?: number;
  selectedId?: number | null;
  returnQuery?: string;
  onSelect?: (id: number) => void;
}) {
  const rowRefs = useRef<Record<number, HTMLLIElement | null>>({});

  useEffect(() => {
    if (!selectedId) return;
    rowRefs.current[selectedId]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  return (
    <ul
      aria-label="Charging stations"
      className="grid min-w-0 divide-y divide-[#D8D0C0] rounded-xl border border-[#D8D0C0] bg-[#FFFCF6]"
    >
      {stations.map((s) => {
        const hasFree = s.free_charger_count > 0;
        const selected = s.id === selectedId;
        const locationLabel =
          s.distance_km != null
            ? `${s.distance_km.toFixed(1)} km away`
            : s.corridor_km != null
              ? `km ${s.corridor_km} from Pune`
              : s.address;

        const params = new URLSearchParams();
        if (connectorFilter) params.set("connector", connectorFilter);
        if (returnQuery) params.set("back", returnQuery);
        const query = params.toString();

        return (
          <li
            key={s.id}
            ref={(el) => {
              rowRefs.current[s.id] = el;
            }}
            className="min-w-0"
          >
            <Link
              href={stationHref(s.id, query)}
              onFocus={() => onSelect?.(s.id)}
              className={`flex min-h-11 items-center justify-between gap-3 px-3.5 py-3 transition first:rounded-t-xl last:rounded-b-xl focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none focus-visible:ring-inset ${
                selected ? "bg-[#FAF0E1]" : "hover:bg-[#F4F0E7]"
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-heading text-[15px] font-bold text-[#252925]">
                    {s.name}
                  </p>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      hasFree
                        ? "border-[#A5CEB9] bg-[#E3EFE8] text-[#134D32]"
                        : "border-[#D8D0C0] bg-[#EAE3D3] text-[#5C6158]"
                    }`}
                  >
                    {hasFree ? (
                      <CheckCircle2 className="size-3" aria-hidden />
                    ) : (
                      <Clock className="size-3" aria-hidden />
                    )}
                    <span>
                      {s.free_charger_count}/{s.charger_count} available
                    </span>
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">Operated by {s.operator_name}</p>
                <p
                  className="text-xs text-muted-foreground"
                  title="Operator-assessed nearby amenities within a short walk, separate from customer reviews."
                >
                  Nearby amenities · {s.amenities_rating}
                </p>
                {/* Consistent order: location, connector, power, tariff */}
                <p className="truncate text-[13px] text-[#5C6158] tabular-nums">
                  {locationLabel}
                  {" · "}
                  {connectorFilter || "Connector unavailable in list"}
                  {" · "}
                  {minPowerFilter ? `${minPowerFilter}+ kW` : "Power unavailable in list"}
                  {" · "}
                  {s.price_from != null ? `From ₹${s.price_from}/kWh` : "Tariff unavailable"}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-[#5C6158]" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
