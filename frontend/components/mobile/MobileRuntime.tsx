"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { WifiOff } from "lucide-react";
import { registerNavigator } from "@/lib/navigate";
import { appPath } from "@/lib/target";

/** Deep links (evconnect://owner/bookings) may only open driver screens. */
export function deepLinkPath(url: string): string | null {
  try {
    const parsed = new URL(url);
    // evconnect://owner/bookings puts "owner" in the host; https links put it in the path.
    const path =
      parsed.protocol === "evconnect:" ? `/${parsed.host}${parsed.pathname}` : parsed.pathname;
    const clean = path.replace(/\/+/g, "/");
    if (!/^\/owner(\/[A-Za-z0-9_-]+)*\/?$/.test(clean)) return null;
    return appPath(`${clean}${parsed.search}`);
  } catch {
    return null;
  }
}

/**
 * Native glue for the mobile build only: router-based navigation, the Android back button,
 * deep links, the status bar, the splash screen and an offline banner.
 */
export default function MobileRuntime() {
  const router = useRouter();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    registerNavigator((path) => router.replace(path));
    return () => registerNavigator(null);
  }, [router]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handles: Promise<{ remove: () => Promise<void> }>[] = [];
    let cancelled = false;

    (async () => {
      const [{ App }, { Network }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
        import("@capacitor/app"),
        import("@capacitor/network"),
        import("@capacitor/status-bar"),
        import("@capacitor/splash-screen"),
      ]);
      if (cancelled) return;

      handles.push(
        App.addListener("backButton", ({ canGoBack }) => {
          if (canGoBack) window.history.back();
          else App.exitApp();
        }),
        App.addListener("appUrlOpen", ({ url }) => {
          const path = deepLinkPath(url);
          if (path) router.push(path);
        }),
        Network.addListener("networkStatusChange", (status) => setOffline(!status.connected)),
      );
      setOffline(!(await Network.getStatus()).connected);

      // The web view starts below the status bar, so no top inset is needed.
      await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
      await StatusBar.setBackgroundColor({ color: "#1E2C26" }).catch(() => undefined);
      await StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
      await SplashScreen.hide();
    })();

    return () => {
      cancelled = true;
      handles.forEach((handle) => handle.then((h) => h.remove()));
    };
  }, [router]);

  if (!offline) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[1000] flex items-center justify-center gap-2 bg-[#A13E22] px-4 py-2 text-sm font-semibold text-white"
    >
      <WifiOff className="size-4" aria-hidden />
      You are offline. Bookings and live status need a connection.
    </div>
  );
}
