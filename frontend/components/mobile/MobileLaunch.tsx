"use client";

import { useEffect, useState } from "react";
import { BrandWordmark } from "@/components/BrandLink";
import { Button } from "@/components/ui/button";
import { readToken } from "@/lib/session";
import { go } from "@/lib/navigate";
import { apiOrigin, appPath } from "@/lib/target";
import { getToken } from "@/lib/token";

// The free Render instance sleeps when idle and takes up to about a minute to wake.
const GIVE_UP_MS = 120_000;
const SLOW_AFTER_MS = 2_500;

async function healthy(): Promise<boolean> {
  try {
    const response = await fetch(`${apiOrigin}/api/v1/health`, { cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

/** The app's start screen: waits for the backend, then opens the driver area or login. */
export default function MobileLaunch() {
  const [phase, setPhase] = useState<"checking" | "waking" | "failed">("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stopped = false;
    const started = Date.now();
    const slow = setTimeout(() => !stopped && setPhase("waking"), SLOW_AFTER_MS);

    (async () => {
      let delay = 1000;
      while (!stopped && !(await healthy())) {
        if (Date.now() - started > GIVE_UP_MS) {
          setPhase("failed");
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay = Math.min(delay * 1.5, 5000);
      }
      if (stopped) return;
      const session = readToken((await getToken()) ?? undefined);
      go(session ? appPath("/owner") : appPath("/login?entrance=driver"));
    })();

    return () => {
      stopped = true;
      clearTimeout(slow);
    };
  }, [attempt]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#1E2C26] px-6 text-center text-[#FAF7EE]">
      <h1 className="rounded-2xl bg-paper px-5 py-4">
        <BrandWordmark alt="EVConnect" className="h-auto w-48" />
      </h1>
      {phase === "checking" && <p className="text-sm text-[#C2CDC7]">Connecting…</p>}
      {phase === "waking" && (
        <div role="status" className="max-w-xs space-y-1">
          <p className="font-semibold">Waking up the server</p>
          <p className="text-sm text-[#C2CDC7]">
            The pilot server sleeps when nobody is using it. This can take up to a minute.
          </p>
        </div>
      )}
      {phase === "failed" && (
        <div role="alert" className="max-w-xs space-y-3">
          <p className="font-semibold">The server did not respond</p>
          <p className="text-sm text-[#C2CDC7]">Check your connection and try again.</p>
          <Button
            className="min-h-11"
            onClick={() => {
              setPhase("checking");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
    </main>
  );
}
