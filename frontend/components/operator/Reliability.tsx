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
    <section className="grid gap-3 rounded-xl border border-warm-border bg-paper p-4 text-sm">
      <h3 className="text-lg font-bold">
        Charger reliability ·{" "}
        {typeof window !== "undefined" && location.pathname.startsWith("/sandbox/") ? 14 : 30} days
      </h3>
      <p>
        Simulated hardware. Uptime excludes faults and offline time. Preventive checks flag two
        faults, two interrupted sessions, three disconnects or uptime below 95% after a day of
        monitoring. Service resets the alert window.
      </p>
      {health.loading && <LoadingState label="Checking charger history…" />}
      {health.error && <ErrorState message={health.error} onRetry={health.reload} />}
      {error && <p role="alert">{error}</p>}
      {health.data?.length === 0 && <p>No chargers at this station.</p>}
      {health.data?.map((bay) => (
        <div key={bay.id} className="border-t border-warm-border pt-3">
          <strong>
            {bay.code} · {bay.uptime === null ? "Uptime unavailable" : bay.uptime + "% uptime"}
          </strong>
          <p>
            {bay.observed_hours} h monitored · {bay.faults} faults ·{" "}
            {Object.values(bay.failures).reduce((sum, n) => sum + n, 0)} recorded interruptions in{" "}
            {bay.sessions} closed sessions
          </p>
          {Object.entries(bay.failures).map(([cause, count]) => (
            <span key={cause}>
              {cause} ({count}){" "}
            </span>
          ))}
          {bay.alert && (
            <p role="status" className="my-2 rounded-lg bg-demand-soft p-2 font-semibold">
              Maintenance alert · {bay.alert}
            </p>
          )}
          <details>
            <summary className="cursor-pointer py-3 font-semibold">
              Recent maintenance and service log
            </summary>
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
          </details>
        </div>
      ))}
    </section>
  );
}
