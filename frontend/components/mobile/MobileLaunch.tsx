"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandWordmark } from "@/components/BrandLink";
import { Button } from "@/components/ui/button";
import { readToken } from "@/lib/session";
import { apiOrigin, appPath } from "@/lib/target";
import { getToken } from "@/lib/token";

// The screens ship inside the APK. Wake the API without blocking local navigation.
async function warmServer() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    await fetch(`${apiOrigin}/api/v1/health`, { cache: "no-store", signal: controller.signal });
  } catch {
    // Sign-in and driver requests report their own connection errors.
  } finally {
    clearTimeout(timer);
  }
}

export default function MobileLaunch() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const watchdog = setTimeout(() => {
      active = false;
      setFailed(true);
    }, 10000);

    void warmServer();
    void getToken().then((token) => {
      if (!active) return;
      const session = readToken(token ?? undefined);
      router.replace(appPath(session?.role === "driver" ? "/owner" : "/login?entrance=driver"));
    });

    return () => {
      active = false;
      clearTimeout(watchdog);
    };
  }, [router]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#1E2C26] px-6 text-center text-[#FAF7EE]">
      <h1 className="rounded-2xl bg-paper px-5 py-4">
        <BrandWordmark alt="EVConnect" className="h-auto w-48" />
      </h1>
      {failed ? (
        <div role="alert" className="max-w-xs space-y-3">
          <p className="font-semibold">EVConnect is taking longer than usual to open.</p>
          <Button className="min-h-11" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="text-sm text-[#C2CDC7]">
          Opening EVConnect…
        </p>
      )}
    </main>
  );
}
