"use client";
import { CarFront, Motorbike, PlugZap, ChartNoAxesCombined, UserRound } from "lucide-react";
import { useState, useEffect } from "react";
import type { Role } from "@/lib/sandbox/state";
const choices = [
  ["car", "EV owner", "Electric car", CarFront],
  ["scooter", "EV owner", "Electric scooter", Motorbike],
  ["lonavala", "Station operator", "Lonavala", PlugZap],
  ["pune", "Station operator", "Pune", PlugZap],
  ["planner", "Infrastructure planner", "Pune–Mumbai corridor", ChartNoAxesCombined],
  ["guest", "My account", "Temporary driver", UserRound],
] as const;
export function Roles() {
  const [guest, setGuest] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SANDBOX === "true")
      void import("@/lib/sandbox/state")
        .then((m) => setGuest(!!m.read()?.guest))
        .catch(() => setError(true));
  }, []);
  if (process.env.NEXT_PUBLIC_SANDBOX !== "true") return null;
  async function start(role: Role) {
    try {
      const { choose } = await import("@/lib/sandbox/state");
      location.assign(
        choose(role) +
          (role === "car"
            ? "?mode=corridor&connector=CCS2"
            : role === "scooter"
              ? "?place=Deccan+Gymkhana&connector=LECCS"
              : ""),
      );
    } catch {
      setError(true);
    }
  }
  return (
    <section
      aria-label="Explore Sandbox"
      className="my-4 rounded-2xl border border-avail bg-avail-soft p-4 text-pine"
    >
      <h2 className="font-serif text-3xl">Explore Sandbox</h2>
      <p className="mt-1 text-sm">
        Explore EVConnect with simulated data. Your changes are private to this session and reset
        automatically.
      </p>
      <div className="mt-3 grid gap-2 min-[360px]:grid-cols-2">
        {choices
          .filter(([r]) => guest || r !== "guest")
          .map(([r, title, detail, Icon]) => (
            <button
              type="button"
              onClick={() => start(r)}
              key={r}
              className="flex items-center gap-2 rounded-xl border border-warm-border bg-paper p-2 text-left hover:border-burnt focus-visible:ring-2 focus-visible:ring-burnt last:odd:col-span-full"
            >
              <Icon className="size-5 shrink-0 text-burnt" aria-hidden />
              <span className="text-xs">
                <strong className="block text-sm">{title}</strong>
                {detail}
              </span>
            </button>
          ))}
      </div>
      {error && <p role="alert">Sandbox unavailable. Allow tab storage and retry.</p>}
    </section>
  );
}
