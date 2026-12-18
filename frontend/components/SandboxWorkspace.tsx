"use client";
import { measurement } from "@/lib/format";
import { usePathname } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import AccessLayout from "@/components/AccessLayout";
import { Roles } from "@/components/SandboxRoles";
import {
  read,
  clear,
  save,
  driver,
  stationFor,
  progress,
  tick,
  finish,
  type State,
} from "@/lib/sandbox/state";
import { begin, receipt } from "@/lib/sandbox/api";
import { Button } from "@/components/ui/button";
const Owner = dynamic(() => import("@/app/owner/layout"));
const Find = dynamic(() => import("@/app/owner/page"));
const Profile = dynamic(() => import("@/app/owner/profile/page"));
const Trip = dynamic(() => import("@/app/owner/trip/page"));
const Bookings = dynamic(() => import("@/app/owner/bookings/page"));
const Station = dynamic(() => import("@/components/owner/StationView"));
const Operator = dynamic(() => import("@/app/operator/page"));
const Planner = dynamic(() => import("@/app/planner/page"));
const Codes = dynamic(() => import("@/app/operator/bay-qr/page.web"));
function exit() {
  clear();
  location.replace("/sandbox");
}
function Controls({ s, path }: { s: State; path: string }) {
  const [error, setError] = useState("");
  const now = s.lastTick ?? s.last;
  const list = s.bookings.filter(
    (r) =>
      r.owner !== "visitor" &&
      (driver(s.role)
        ? r.owner === s.role
        : s.role !== "planner" && Math.floor(r.bay / 100) === stationFor(s).id) &&
      (!r.cleared || (r.finished && now - r.finished < 60000)) &&
      ["booked", "checked_in", "completed"].includes(r.status),
  );
  return (
    <div className="bg-pine px-3 py-2 text-sm text-paper">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
        <strong className="mr-auto">● Sandbox Mode</strong>
        <a href="/sandbox" className="underline">
          Switch Role
        </a>
        <button
          onClick={() => {
            if (confirm("Reset all bookings, charging sessions and role changes in this tab?"))
              exit();
          }}
        >
          Reset Demo
        </button>
        <button onClick={exit}>Exit</button>
      </div>
      {list.map((r) => {
        const st = s.stations[Math.floor(r.bay / 100) - 1],
          c = st.chargers.find((c) => c.id === r.bay)!;
        const p = progress(r, now);
        return (
          <div
            key={r.id}
            className="mx-auto mt-2 flex max-w-6xl flex-wrap items-center gap-3 rounded-xl bg-paper p-2 text-pine"
          >
            <strong>
              {st.short_name} · {c.code}
            </strong>
            {r.finished ? (
              <span>
                Complete · {receipt(r).energy_kwh} kWh · ₹{receipt(r).total}{" "}
                {r.walk ? "walk-in bill" : "· ₹" + receipt(r).balance_due + " due after deposit"}
              </span>
            ) : r.started ? (
              <>
                <span>
                  60× speed · {Math.floor((now - r.started) / 1000)} simulated min ·{" "}
                  {measurement(p.percent)}% · {p.energy.toFixed(2)} kWh · ₹
                  {(p.energy * r.price).toFixed(2)}
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    finish(r, Date.now());
                    save(s);
                    location.reload();
                  }}
                >
                  Complete charging
                </Button>
              </>
            ) : (
              <>
                <span>Fast check-in · simulated payment</span>
                <Button
                  size="sm"
                  onClick={() => {
                    try {
                      begin(s, r, Date.now());
                      save(s);
                      location.reload();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {driver(s.role) ? "Simulate QR scan & start" : "Start charging"}
                </Button>
              </>
            )}
            {r.finished && !r.cleared && (
              <button
                className="underline"
                onClick={() => {
                  r.cleared = true;
                  save(s);
                  location.reload();
                }}
              >
                Confirm bay clear
              </button>
            )}
            {driver(s.role) && !path.endsWith("bookings") && (
              <a className="underline" href="/sandbox/owner/bookings">
                My bookings
              </a>
            )}
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Workspace() {
  const path = usePathname().replace(/\/$/, "");
  const [state, setState] = useState<State>();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SANDBOX !== "true") return;
    function refresh() {
      const s = read();
      if (!s) {
        if (path !== "/sandbox") exit();
        return;
      }
      if (tick(s, Date.now())) {
        save(s);
        return;
      }
      setState({ ...s, lastTick: Date.now() });
    }
    function touch() {
      const s = read();
      if (s && Date.now() - s.last >= 1000) {
        s.last = Date.now();
        save(s, false);
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
      else refresh();
    }
    refresh();
    const timer = setInterval(refresh, 1000);
    window.addEventListener("sandbox-change", refresh);
    window.addEventListener("pageshow", restore);
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, touch));
    return () => {
      clearInterval(timer);
      window.removeEventListener("sandbox-change", refresh);
      window.removeEventListener("pageshow", restore);
      events.forEach((e) => window.removeEventListener(e, touch));
    };
  }, [path]);
  if (process.env.NEXT_PUBLIC_SANDBOX !== "true")
    return <a href="/login">Sandbox closed · Sign in</a>;
  if (path === "/sandbox")
    return (
      <AccessLayout action={<a href="/login">Team sign-in</a>}>
        <h1 className="font-serif text-4xl text-pine">Choose your role</h1>
        <Roles />
        {state && <button onClick={exit}>Exit and clear this session</button>}
        {process.env.NEXT_PUBLIC_EXHIBITION === "true" && (
          <a className="block py-3 font-semibold text-burnt" href="/register?sandbox=1">
            Create a temporary driver account
          </a>
        )}
      </AccessLayout>
    );
  if (!state) return <p>Opening sandbox…</p>;
  const area = driver(state.role) ? "owner" : state.role === "planner" ? "planner" : "operator";
  if (path.split("/")[2] !== area) return <a href="/sandbox">Choose a sandbox role</a>;
  return (
    <>
      <Controls s={state} path={path} />
      {area === "operator" ? (
        path.endsWith("bay-qr") ? (
          <Codes />
        ) : (
          <Operator />
        )
      ) : area === "planner" ? (
        <Planner />
      ) : (
        <Owner>
          {path.includes("/stations/") ? (
            <Station rawId={path.split("/").at(-1)!} />
          ) : path.endsWith("trip") ? (
            <Trip />
          ) : path.endsWith("profile") ? (
            <Profile />
          ) : path.endsWith("bookings") ? (
            <Bookings />
          ) : (
            <Find />
          )}
        </Owner>
      )}
    </>
  );
}
export default function Sandbox() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}
