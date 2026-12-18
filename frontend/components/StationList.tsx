"use client";
import { measurement } from "@/lib/format";

import Link from "@/components/WorkspaceLink";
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
    <ul aria-label="Charging stations" className="grid min-w-0 gap-2.5">
      {stations.map((s) => {
        const hasFree = s.free_charger_count > 0;
        const selected = s.id === selectedId;
        const locationLabel =
          s.distance_km != null
            ? `${s.distance_km.toFixed(2)} km away`
            : s.corridor_km != null
              ? `km ${measurement(s.corridor_km)} from Pune`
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
              className={`flex min-h-11 items-center justify-between gap-2 rounded-2xl border px-4 py-4 transition focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none focus-visible:ring-inset ${
                selected
                  ? "border-burnt bg-demand-soft"
                  : "border-warm-border bg-paper hover:border-burnt hover:bg-limestone"
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words font-heading text-base font-bold text-[#252925]">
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
                <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-warm-border pt-2 text-sm tabular-nums">
                  <span>{locationLabel}</span>
                  <strong className="text-burnt">
                    {s.price_from != null ? `From ₹${s.price_from}/kWh` : "Tariff unavailable"}
                  </strong>
                </div>
                <p className="text-xs text-muted-ink">
                  {[
                    connectorFilter,
                    minPowerFilter ? `${minPowerFilter}+ kW` : "",
                    "Amenities · " + s.amenities_rating,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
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
