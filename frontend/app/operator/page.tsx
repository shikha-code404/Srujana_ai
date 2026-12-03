"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import AppHeader from "@/components/AppHeader";
import ChargerBoard from "@/components/operator/ChargerBoard";
import ChargerSetup from "@/components/operator/ChargerSetup";
import KpiRow from "@/components/operator/KpiRow";
import UnmetList from "@/components/operator/UnmetList";
import WalkInPanel from "@/components/operator/WalkInPanel";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap } from "@/lib/api";

// Charts measure the screen, so they only render in the browser.
const HourlyCharts = dynamic(() => import("@/components/operator/HourlyCharts"), {
  ssr: false,
  loading: () => <LoadingState label="Loading charts…" />,
});

function Dashboard() {
  const router = useRouter();
  const wanted = Number(useSearchParams().get("station"));
  const stations = useAsync("operator-stations", () =>
    unwrap(api.GET("/api/v1/operator/stations")),
  );
  const station = stations.data?.find((s) => s.id === wanted) ?? stations.data?.[0];
  const id = station?.id ?? null;
  const board = useAsync(id === null ? null : `dashboard-${id}`, () =>
    unwrap(
      api.GET("/api/v1/operator/stations/{station_id}/dashboard", {
        params: { path: { station_id: id! } },
      }),
    ),
  );
  const { connected } = useLiveStation(id, board.reload);
  // Moves the "now" line and totals along even when nothing happens.
  useInterval(board.reload, 30_000);

  if (stations.loading) return <LoadingState label="Loading your stations…" />;
  if (!stations.data) {
    return <ErrorState message={stations.error ?? "Unavailable"} onRetry={stations.reload} />;
  }
  if (!station) return <EmptyState>No stations are assigned to your account.</EmptyState>;
  const data = board.data;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl">{station.name}</h1>
        <label className="grid w-full gap-1 text-sm sm:w-72">
          Station
          <NativeSelect
            className="w-full"
            value={String(station.id)}
            onChange={(e) => router.replace(`/operator?station=${e.target.value}`)}
          >
            {stations.data.map((s) => (
              <NativeSelectOption key={s.id} value={String(s.id)}>
                {s.name} ({s.charger_count})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      </div>
      {board.loading && <LoadingState label="Loading dashboard…" />}
      {board.error && <ErrorState message={board.error} onRetry={board.reload} />}
      {data && (
        <>
          {data.expansion.suggested && (
            <div role="alert" className="rounded-xl bg-mint p-4 text-mint-ink">
              <p className="font-heading text-lg font-bold">Add 2 more DC chargers</p>
              <p className="text-sm">{data.expansion.reason}</p>
            </div>
          )}
          <KpiRow data={data} />
          <ChargerBoard
            key={data.station_id}
            data={data}
            connected={connected}
            onChange={board.reload}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <WalkInPanel key={data.station_id} data={data} onChange={board.reload} />
            <UnmetList data={data} />
          </div>
          <ChargerSetup
            key={`charger-setup-${data.station_id}`}
            stationId={data.station_id}
            onAdded={() => {
              board.reload();
              stations.reload();
            }}
          />
          <HourlyCharts data={data} />
        </>
      )}
    </div>
  );
}

export default function OperatorPage() {
  return (
    <>
      <AppHeader title="Operator dashboard" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4">
        <Suspense fallback={<LoadingState />}>
          <Dashboard />
        </Suspense>
      </main>
    </>
  );
}
