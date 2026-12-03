"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import BookingPanel from "@/components/owner/BookingPanel";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import StatusChip from "@/components/StatusChip";
import { useAsync } from "@/hooks/useAsync";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap } from "@/lib/api";
import { formatRupees, words } from "@/lib/format";

function Station() {
  const raw = Number(useParams<{ id: string }>().id);
  const id = Number.isInteger(raw) && raw > 0 ? raw : null;
  const query = useSearchParams();
  const station = useAsync(id === null ? null : `station-${id}`, () =>
    unwrap(api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: id! } } })),
  );
  const { connected } = useLiveStation(id, station.reload);

  if (id === null) return <EmptyState>That station does not exist.</EmptyState>;
  if (station.loading) return <LoadingState label="Loading station…" />;
  const data = station.data;
  if (!data) {
    return <ErrorState message={station.error ?? "Station unavailable"} onRetry={station.reload} />;
  }

  return (
    <div className="grid gap-4">
      <Link href="/owner" className="text-sm underline">
        ← All stations
      </Link>
      <div>
        <h1 className="text-2xl">{data.name}</h1>
        <p className="text-sm text-muted-foreground">{data.address}</p>
        {data.amenities.length > 0 && (
          <p className="text-sm text-muted-foreground">{data.amenities.map(words).join(" · ")}</p>
        )}
      </div>
      {station.error && <ErrorState message={station.error} onRetry={station.reload} />}
      <section className="grid gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg">Chargers</h2>
          <span className="text-xs text-muted-foreground">
            {connected ? "● Live" : "○ Reconnecting…"}
          </span>
        </div>
        {data.chargers.length === 0 && <EmptyState>No chargers at this station.</EmptyState>}
        <ul className="grid gap-2">
          {data.chargers.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-xl border p-3"
            >
              <div>
                <p className="font-heading font-bold">{c.code}</p>
                <p className="text-sm text-muted-foreground">
                  {c.charger_type} {c.power_kw} kW · {c.connector} · {formatRupees(c.price_per_kwh)}
                  /kWh
                </p>
              </div>
              <StatusChip status={c.status} />
            </li>
          ))}
        </ul>
      </section>
      {data.chargers.length > 0 && (
        <BookingPanel
          key={data.id}
          station={data}
          initialConnector={query.get("connector")}
          initialSlot={query.get("slot")}
          onBooked={station.reload}
        />
      )}
    </div>
  );
}

export default function StationPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading station…" />}>
      <Station />
    </Suspense>
  );
}
