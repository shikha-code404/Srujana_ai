"use client";
import { quantity } from "@/lib/format";

import Link from "@/components/WorkspaceLink";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, MapPin } from "lucide-react";
import { LiveBadge } from "@/components/Controls";
import NearbyPlaces from "@/components/owner/NearbyPlaces";
import BookingPanel, { type WindowAvailability } from "@/components/owner/BookingPanel";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import StatusChip from "@/components/StatusChip";
import { useAsync } from "@/hooks/useAsync";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap } from "@/lib/api";
import { formatRupees, words } from "@/lib/format";
import { appPath } from "@/lib/target";

/**
 * A station's live detail and booking view. The web route passes the id from
 * /owner/stations/{id}; the mobile export passes it from /owner/station/?id={id}.
 * Callers wrap it in <Suspense> because it reads the search params.
 */
export default function StationView({ rawId }: { rawId: string | null }) {
  const raw = Number(rawId);
  const id = Number.isInteger(raw) && raw > 0 ? raw : null;
  const query = useSearchParams();
  const backQuery = query.get("back");
  const backHref = appPath(backQuery ? `/owner?${backQuery}` : `/owner?station=${raw}`);
  const station = useAsync(id === null ? null : `station-${id}`, () =>
    unwrap(api.GET("/api/v1/stations/{station_id}", { params: { path: { station_id: id! } } })),
  );
  const { connected } = useLiveStation(id, station.reload);
  const [availability, setAvailability] = useState<WindowAvailability | null>(null);
  const vehicles = useAsync(
    station.data && !station.data.chargers.some((c) => c.compatible !== false)
      ? "alternative-connectors"
      : null,
    () => unwrap(api.GET("/api/v1/auth/vehicles")),
  );
  const vehicleConnectors = vehicles.data?.find((v) => v.active)?.connectors;

  if (id === null) return <EmptyState>That station does not exist.</EmptyState>;
  if (station.loading) return <LoadingState label="Loading station…" />;
  const data = station.data;
  if (!data) {
    return <ErrorState message={station.error ?? "Station unavailable"} onRetry={station.reload} />;
  }

  const compatible = data.chargers.filter((c) => c.compatible !== false);
  const selectedWindow = availability?.stationId === data.id ? availability : null;
  const total = selectedWindow?.bays.length ?? compatible.length;
  const freeCount = selectedWindow
    ? selectedWindow.bays.filter((bay) => bay.available).length
    : compatible.filter((c) => c.status === "available").length;
  const availabilityColors =
    freeCount > 0
      ? "border-[#A5CEB9] bg-[#E3EFE8] text-[#134D32]"
      : "border-amber-300 bg-amber-50 text-amber-900";

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#A13E22] underline-offset-4 transition hover:bg-[#EAE3D3] hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          <span>All stations</span>
        </Link>
        <LiveBadge connected={connected} />
      </div>

      {/* Availability & Lead Header */}
      <div className="rounded-3xl border border-warm-border bg-limestone p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="font-serif text-3xl font-normal tracking-tight text-pine sm:text-4xl">
              {data.name}
            </h2>
            <p className="text-sm text-muted-foreground">Operated by {data.operator_name}</p>
            <p className="inline-flex items-center gap-1.5 text-sm text-[#5C6158]">
              <MapPin className="size-4 shrink-0 text-[#A13E22]" aria-hidden />
              <span>{data.address}</span>
            </p>
          </div>
          <div
            className={`rounded-lg border px-3 py-2 text-right ${availabilityColors}`}
            aria-live="polite"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide">
              {selectedWindow
                ? `Selected window · ${selectedWindow.time} IST`
                : "Live availability"}
            </p>
            <p className="text-base font-bold tabular-nums">
              {total === 0 ? "No eligible bays" : `${freeCount} of ${total} compatible available`}
            </p>
          </div>
        </div>
      </div>

      {station.error && <ErrorState message={station.error} onRetry={station.reload} />}

      {/* Available Chargers + Booking Flow */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0">
          {vehicles.error && <ErrorState message={vehicles.error} onRetry={vehicles.reload} />}
          {compatible.length > 0 || vehicleConnectors?.length ? (
            <BookingPanel
              key={data.id}
              station={data}
              fallback={vehicleConnectors}
              initialConnector={query.get("connector")}
              initialSlot={query.get("slot")}
              initialQuery={query.toString()}
              onBooked={station.reload}
              onAvailability={setAvailability}
            />
          ) : (
            <p>
              No compatible chargers for your vehicle.{" "}
              <Link href="/owner/profile" className="underline">
                Review your vehicle
              </Link>
              .
            </p>
          )}
        </div>

        <div className="grid gap-4">
          <section className="grid gap-3 rounded-3xl border border-warm-border bg-limestone p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#252925]">Chargers right now</h2>
              <span className="text-xs font-medium text-[#5C6158] tabular-nums">
                {data.chargers.length} total
              </span>
            </div>
            {data.chargers.length === 0 && <EmptyState>No chargers at this station.</EmptyState>}
            <ul className="divide-y divide-[#D8D0C0] rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/60">
              {data.chargers.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-heading font-semibold text-[#252925]">{c.code}</p>
                    {c.supported_brands?.length ? (
                      <p className="text-xs">
                        Operator-declared support: {c.supported_brands.join(", ")}
                        {c.supported_models?.length ? ` (${c.supported_models.join(", ")})` : ""}
                      </p>
                    ) : null}
                    {c.access_notes && (
                      <p className="text-xs text-muted-foreground">{c.access_notes}</p>
                    )}
                    <p className="text-xs text-[#5C6158] tabular-nums">
                      {c.charger_type} {quantity(c.power_kw)} kW · {c.connector} ·{" "}
                      {c.compatible === false
                        ? "Not compatible with your vehicle"
                        : `${formatRupees(c.price_per_kwh)}/kWh`}
                    </p>
                  </div>
                  <StatusChip status={c.status} />
                </li>
              ))}
            </ul>
          </section>

          <NearbyPlaces
            places={data.nearby_places ?? []}
            rating={data.amenities_rating ?? "Not assessed"}
            mapped={data.mapped_places ?? []}
            checkedOn={data.mapped_places_checked_on}
            stationQuery={`food and cafes near ${data.lat},${data.lng}`}
          />
          {data.amenities.length > 0 && (
            <section className="rounded-xl border border-[#D8D0C0] bg-[#EAE3D3]/60 p-4 text-sm">
              <h2 className="text-sm font-semibold text-[#252925]">Amenities &amp; site notes</h2>
              <p className="mt-1 capitalize text-[#5C6158]">
                {data.amenities.map(words).join(" · ")}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
