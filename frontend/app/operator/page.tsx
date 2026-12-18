"use client";

import dynamic from "next/dynamic";
import { Suspense, useState } from "react";
import { Activity, BarChart3, PlusCircle, Users } from "lucide-react";
import AppShell, { type ShellNavItem } from "@/components/AppShell";
import { LiveBadge } from "@/components/Controls";
import ChargerBoard from "@/components/operator/ChargerBoard";
import Reliability from "@/components/operator/Reliability";
import StationSettings from "@/components/operator/StationSettings";
import ChargerSetup from "@/components/operator/ChargerSetup";
import KpiRow from "@/components/operator/KpiRow";
import UnmetList from "@/components/operator/UnmetList";
import DecisionBand from "@/components/DecisionBand";
import WalkInPanel, { readyBays } from "@/components/operator/WalkInPanel";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import StationTrends from "@/components/operator/StationTrends";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { useLiveStation } from "@/hooks/useLiveStation";
import { api, unwrap } from "@/lib/api";
import { formatDay, formatTime } from "@/lib/format";

// Charts measure the screen, so they only render in the browser.
const HourlyCharts = dynamic(() => import("@/components/operator/HourlyCharts"), {
  ssr: false,
  loading: () => <LoadingState label="Loading charts…" />,
});

type OperatorSection = "board" | "walkins" | "insights" | "onboarding";

function jumpTo(id: OperatorSection, setSection: (s: OperatorSection) => void) {
  setSection(id);
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function Dashboard() {
  const [section, setSection] = useState<OperatorSection>("board");
  const stations = useAsync("operator-stations", () =>
    unwrap(api.GET("/api/v1/operator/stations")),
  );
  const station = stations.data?.[0];
  const id = station?.id ?? null;
  const board = useAsync(id === null ? null : `dashboard-${id}`, () =>
    unwrap(
      api.GET("/api/v1/operator/stations/{station_id}/dashboard", {
        params: { path: { station_id: id! } },
      }),
    ),
  );
  const { connected } = useLiveStation(id, board.reload);
  // Refresh the schedule and totals between station events.
  useInterval(board.reload, 30_000);

  const nav: ShellNavItem[] = [
    {
      id: "board",
      label: "Live board",
      mobileLabel: "Board",
      icon: <Activity className="size-4 shrink-0" aria-hidden />,
      active: section === "board",
      onClick: () => jumpTo("board", setSection),
    },
    {
      id: "walkins",
      label: "Walk-ins",
      mobileLabel: "Walk-ins",
      icon: <Users className="size-4 shrink-0" aria-hidden />,
      active: section === "walkins",
      onClick: () => jumpTo("walkins", setSection),
    },
    {
      id: "insights",
      label: "Insights",
      mobileLabel: "Insights",
      icon: <BarChart3 className="size-4 shrink-0" aria-hidden />,
      active: section === "insights",
      onClick: () => jumpTo("insights", setSection),
    },
    {
      id: "onboarding",
      label: "Add charger",
      mobileLabel: "Chargers",
      icon: <PlusCircle className="size-4 shrink-0" aria-hidden />,
      active: section === "onboarding",
      onClick: () => jumpTo("onboarding", setSection),
    },
  ];

  const data = board.data;
  const release = data?.chargers.filter((c) => c.bay_release_required) ?? [];
  const issues =
    data?.chargers.filter((c) => c.status === "offline" || c.status === "faulty") ?? [];
  const waiting = data?.walk_in_arrivals.length ?? 0;
  const free = data ? readyBays(data).length : 0;
  const currentEnd = data?.chargers
    .flatMap((c) =>
      c.reservations
        .filter(
          (r) =>
            r.status !== "completed" &&
            Date.parse(r.start) <= Date.parse(data.now) &&
            Date.parse(r.end) > Date.parse(data.now),
        )
        .map((r) => r.end),
    )
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const next = data?.chargers
    .flatMap((c) =>
      c.reservations
        .filter((r) => r.status === "booked" && Date.parse(r.start) > Date.parse(data.now))
        .map((r) => ({ code: c.code, start: r.start })),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const queueFirst = waiting > 0 && !release.length && !issues.length;
  const pageTitle = station ? station.name : "Operator dashboard";
  const pageSubtitle = data
    ? `${formatDay(data.now)} · ${formatTime(data.now)} IST`
    : "Live station board & walk-in triage";

  const contextActions = station ? <LiveBadge connected={connected} /> : undefined;

  return (
    <AppShell
      layout="operator"
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      roleTag="Operations"
      nav={nav}
      contextActions={contextActions}
    >
      <div className="grid gap-6">
        {stations.loading && <LoadingState label="Loading your stations…" />}
        {!stations.loading && !stations.data && (
          <ErrorState message={stations.error ?? "Unavailable"} onRetry={stations.reload} />
        )}
        {!stations.loading && stations.data && !station && (
          <EmptyState>No station is assigned to your account.</EmptyState>
        )}

        {station && board.loading && <LoadingState label="Loading dashboard…" />}
        {station && board.error && <ErrorState message={board.error} onRetry={board.reload} />}

        {station && data && (
          <>
            <DecisionBand
              label="Station overview"
              title={
                release.length
                  ? "Verify bay clearance · " + release.map((c) => c.code).join(", ")
                  : issues.length
                    ? "Check equipment · " + issues.map((c) => c.code).join(", ")
                    : queueFirst
                      ? "Review the walk-in queue"
                      : !data.chargers.length
                        ? "Add your first charger"
                        : free
                          ? "Ready for walk-in checks"
                          : "All bays in use or reserved"
              }
              description={
                release.length
                  ? "Confirm release only after the vehicle leaves."
                  : currentEnd && !free
                    ? "Earliest booked end · " +
                      formatTime(currentEnd) +
                      " IST. Verify bay clearance before use."
                    : next
                      ? "Next booking at " + formatTime(next.start) + " IST on " + next.code
                      : "No upcoming bookings on this board."
              }
              metrics={[
                ["Free bays", free + " / " + data.chargers.length],
                ["Waiting", waiting],
                ["Offline or faulty", issues.length],
              ]}
              action={!data.chargers.length ? "Set up" : queueFirst ? "Review queue" : "View bays"}
              onClick={() =>
                jumpTo(
                  !data.chargers.length ? "onboarding" : queueFirst ? "walkins" : "board",
                  setSection,
                )
              }
            />

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px]">
              <div id="board" className="min-w-0 scroll-mt-24">
                <ChargerBoard
                  key={data.station_id}
                  data={data}
                  connected={connected}
                  onChange={board.reload}
                />
              </div>
              <div id="walkins" className="min-w-0 scroll-mt-24">
                <WalkInPanel key={data.station_id} data={data} onChange={board.reload} />
              </div>
            </div>

            {/* 2. Utilisation & Revenue Summaries + Analytics */}
            <div id="insights" className="grid gap-4 scroll-mt-24">
              <section aria-label="Station performance summary" className="grid gap-2.5">
                <h2 className="font-serif text-3xl font-normal text-pine">Station performance</h2>
                <KpiRow data={data} />
                <Reliability key={data.station_id} station={data.station_id} />
              </section>

              <StationTrends data={data} />
              <div className="grid gap-4 lg:grid-cols-2">
                <UnmetList data={data} />
                <HourlyCharts data={data} />
              </div>
            </div>

            {/* 3. Charger Onboarding */}
            <div id="onboarding" className="grid gap-4 scroll-mt-24">
              <StationSettings key={data.station_id} stationId={data.station_id} />
              <ChargerSetup
                key={`charger-setup-${data.station_id}`}
                stationId={data.station_id}
                onAdded={() => {
                  board.reload();
                  stations.reload();
                }}
              />
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function OperatorPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <LoadingState label="Loading operator portal…" />
        </div>
      }
    >
      <Dashboard />
    </Suspense>
  );
}
