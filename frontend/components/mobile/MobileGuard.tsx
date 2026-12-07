"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth";
import { go } from "@/lib/navigate";
import { readToken } from "@/lib/session";
import { appPath, isMobileBuild } from "@/lib/target";
import { getToken } from "@/lib/token";

/**
 * The mobile build's replacement for proxy.ts: send signed-out users to login and keep
 * operators and planners out of the driver app. Routing only: FastAPI still checks the
 * token and role on every request. The web build relies on proxy.ts and renders children.
 */
export default function MobileGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<"checking" | "driver" | "other">(
    isMobileBuild ? "checking" : "driver",
  );

  useEffect(() => {
    if (!isMobileBuild) return;
    let active = true;
    getToken().then((token) => {
      if (!active) return;
      const session = readToken(token ?? undefined);
      if (!session) {
        go(appPath(`/login?next=${encodeURIComponent(pathname)}`));
        return;
      }
      setState(session.role === "driver" ? "driver" : "other");
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  if (state === "driver") return children;
  if (state === "checking") return <LoadingState label="Opening EVConnect…" />;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-bold">Use the website for this account</h1>
      <p className="text-sm text-[#5C6158]">
        The app is for EV drivers. Operators and planners sign in on the EVConnect website.
      </p>
      <Button
        className="min-h-11"
        onClick={async () => {
          await logout();
          go(appPath("/login?entrance=driver"));
        }}
      >
        Sign in as a driver
      </Button>
    </main>
  );
}
