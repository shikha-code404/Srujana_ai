"use client";

import { QRCodeSVG } from "qrcode.react";
import Link from "@/components/WorkspaceLink";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";

/**
 * A printable sheet of bay QR codes for one of the operator's stations (web only).
 * Drivers scan the code at their booked bay in the app to check in. Open it as
 * /operator/bay-qr?station=<id>. Codes change if the backend's JWT_SECRET is rotated.
 */
function Sheet() {
  const selected = Number(useSearchParams().get("station"));
  const stations = useAsync("operator-stations", () =>
    unwrap(api.GET("/api/v1/operator/stations")),
  );
  const stationId =
    Number.isInteger(selected) && selected > 0 ? selected : (stations.data?.[0]?.id ?? null);
  const codes = useAsync(stationId === null ? null : `bay-codes-${stationId}`, () =>
    unwrap(
      api.GET("/api/v1/operator/stations/{station_id}/bay-codes", {
        params: { path: { station_id: stationId! } },
      }),
    ),
  );

  if (stations.loading) return <LoadingState label="Loading your stations…" />;
  if (stations.error) return <ErrorState message={stations.error} onRetry={stations.reload} />;
  if (stationId === null) return <EmptyState>You do not manage any stations.</EmptyState>;
  const name = stations.data?.find((s) => s.id === stationId)?.name ?? `Station ${stationId}`;

  return (
    <main className="mx-auto grid max-w-5xl gap-5 p-6 print:p-0">
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Bay QR codes · {name}</h1>
          <p className="text-sm text-[#5C6158]">
            Print and fix each code at its bay. Drivers scan it in the app to check in.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stations.data && stations.data.length > 1 && (
            <nav aria-label="Stations" className="flex flex-wrap gap-1">
              {stations.data.map((s) => (
                <Link
                  key={s.id}
                  href={`/operator/bay-qr?station=${s.id}`}
                  aria-current={s.id === stationId ? "page" : undefined}
                  className="rounded-lg px-2 py-1 text-sm underline aria-[current=page]:font-bold"
                >
                  {s.short_name}
                </Link>
              ))}
            </nav>
          )}
          <Button onClick={() => window.print()}>Print</Button>
        </div>
      </header>
      {codes.loading && <LoadingState label="Loading codes…" />}
      {codes.error && <ErrorState message={codes.error} onRetry={codes.reload} />}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
        {codes.data?.map((bay) => (
          <li
            key={bay.charger_id}
            className="flex break-inside-avoid flex-col items-center gap-2 rounded-xl border border-[#D8D0C0] bg-white p-5"
          >
            <QRCodeSVG value={bay.qr_text} size={200} title={`Bay QR for ${bay.charger_code}`} />
            <p className="text-lg font-bold">{bay.charger_code}</p>
            <p className="text-sm text-[#5C6158]">
              {name} · {bay.connector} · scan in the EVConnect app to check in
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function BayQrPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading…" />}>
      <Sheet />
    </Suspense>
  );
}
