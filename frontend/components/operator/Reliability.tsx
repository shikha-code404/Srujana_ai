import { ChevronDown, Wrench } from "lucide-react";
import { api, unwrap } from "@/lib/api";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/States";
import { useState } from "react";
import { useLiveStation } from "@/hooks/useLiveStation";
export default function Reliability({ station }: { station: number }) {
  const health = useAsync(String(station), () =>
    unwrap(
      api.GET("/api/v1/operator/stations/{station_id}/reliability", {
        params: { path: { station_id: station } },
      }),
    ),
  );
  useLiveStation(station, health.reload);
  useInterval(health.reload, 30000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="min-w-0 pt-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <h3 className="text-lg font-bold">Charger reliability</h3>
        <span className="text-xs text-muted-ink">
          Simulated hardware ·{" "}
          {typeof window !== "undefined" && location.pathname.startsWith("/sandbox/") ? 14 : 30}{" "}
          days
        </span>
      </div>
      {health.loading && <LoadingState label="Checking charger history…" />}
      {health.error && <ErrorState message={health.error} onRetry={health.reload} />}
      {error && <p role="alert">{error}</p>}
      {health.data?.length === 0 && <p>No chargers at this station.</p>}

      {health.data?.map((bay) => (
        <div key={bay.id} className="border-t border-warm-border py-3">
          <details className="group">
            <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md focus-visible:outline-2 sm:grid-cols-[1fr_1.5fr_2fr_auto] sm:gap-5 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-bold">
                <span
                  aria-hidden
                  className={
                    bay.alert
                      ? "size-2 rounded-full bg-burnt"
                      : bay.uptime === null
                        ? "size-2 rounded-full bg-muted-ink"
                        : "size-2 rounded-full bg-avail"
                  }
                />
                {bay.code}
              </span>
              <span className="flex items-center gap-3 font-semibold tabular-nums">
                {bay.uptime === null ? (
                  "Uptime unavailable"
                ) : (
                  <>
                    <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-90">
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        strokeWidth="4"
                        className="stroke-limestone"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        strokeWidth="4"
                        pathLength="100"
                        strokeDasharray={bay.uptime + " 100"}
                        className={bay.alert ? "stroke-burnt" : "stroke-avail"}
                      />
                    </svg>
                    {bay.uptime.toFixed(2)}% uptime
                  </>
                )}
              </span>
              <span className="text-xs text-muted-ink tabular-nums">
                {bay.sessions} sessions · {bay.faults} {bay.faults === 1 ? "fault" : "faults"}
              </span>
              <span className="flex items-center justify-end gap-1 text-xs font-semibold text-burnt">
                Service log
                <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
              </span>
            </summary>
            <div className="mt-3 space-y-2 rounded-xl bg-limestone p-3">
              <p>
                {bay.observed_hours.toFixed(2)} h monitored ·{" "}
                {Object.values(bay.failures).reduce((sum, n) => sum + n, 0)} interruptions
              </p>
              {Object.entries(bay.failures)
                .filter(([, count]) => count > 0)
                .map(([cause, count]) => (
                  <p key={cause}>
                    {cause} ({count})
                  </p>
                ))}
              {!bay.history.length && <p>No service recorded.</p>}
              {bay.history.map((entry, i) => (
                <p className="break-words" key={i}>
                  {new Date(entry.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST ·{" "}
                  {entry.work}
                </p>
              ))}
              <form
                className="mt-2 flex flex-wrap items-end gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  setBusy(true);
                  setError("");
                  try {
                    await unwrap(
                      api.POST("/api/v1/operator/chargers/{charger_id}/maintenance", {
                        params: { path: { charger_id: bay.id } },
                        body: { work: String(new FormData(form).get("work")) },
                      }),
                    );
                    form.reset();
                    health.reload();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label className="min-w-0 flex-1">
                  Completed work
                  <Input required name="work" maxLength={300} pattern=".*\S.*" />
                </label>
                <Button disabled={busy}>Log service</Button>
              </form>
            </div>
          </details>
          {bay.alert && (
            <p
              role="status"
              className="mt-2 flex items-start gap-2 rounded-lg bg-demand-soft p-2 text-sm"
            >
              <Wrench aria-hidden className="mt-0.5 size-4 shrink-0 text-burnt" />
              <span>
                <strong>Maintenance alert</strong> · {bay.alert}
              </span>
            </p>
          )}
        </div>
      ))}
      <details className="border-t border-warm-border py-3 text-xs text-muted-ink">
        <summary className="cursor-pointer font-semibold">How uptime and alerts work</summary>
        <p className="mt-2 max-w-prose">
          Uptime excludes faults and offline time. Preventive checks flag two faults, two
          interrupted sessions, three disconnects or uptime below 95% after a day of monitoring.
          Service resets the alert window.
        </p>
      </details>
    </section>
  );
}
