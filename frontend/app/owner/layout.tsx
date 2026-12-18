"use client";

import Link from "@/components/WorkspaceLink";
import { usePathname } from "next/navigation";
import { CalendarCheck, Compass, Route, UserRound } from "lucide-react";
import AppShell, { type ShellNavItem } from "@/components/AppShell";
import ChargingReminder from "@/components/owner/ChargingReminder";
import MobileGuard from "@/components/mobile/MobileGuard";
import { isStationPath } from "@/lib/routes";
import { isMobileBuild } from "@/lib/target";

function pageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith("/owner/profile"))
    return { title: "My vehicle", subtitle: "Range, battery and charger compatibility" };
  if (isStationPath(pathname)) {
    return { title: "Station details", subtitle: "Compare bays and reserve a time in IST." };
  }
  if (pathname.startsWith("/owner/bookings")) {
    return {
      title: "My bookings",
      subtitle: "Charging passes and recent activity · All times in IST",
    };
  }
  if (pathname.startsWith("/owner/trip")) {
    return {
      title: "Trip planner",
      subtitle: "Plan around your battery, with a 15% arrival reserve.",
    };
  }
  return {
    title: "Find chargers",
    subtitle: "Pune and the Mumbai corridor",
  };
}

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  // The mobile export uses trailing slashes; compare without them.
  const path = usePathname()
    .replace(/^\/sandbox/, "")
    .replace(/(.)\/$/, "$1");
  const meta = pageMeta(`${path}/`);

  const webNav: ShellNavItem[] = [
    {
      id: "find",
      href: "/owner",
      label: "Find chargers",
      mobileLabel: isMobileBuild ? "Map" : "Find",
      icon: <Compass className="size-4 shrink-0" aria-hidden />,
      active: path === "/owner" || isStationPath(`${path}/`),
    },
    {
      id: "bookings",
      href: "/owner/bookings",
      label: "My bookings",
      mobileLabel: "Bookings",
      icon: <CalendarCheck className="size-4 shrink-0" aria-hidden />,
      active: path.startsWith("/owner/bookings"),
    },
    {
      id: "trip",
      href: "/owner/trip",
      label: "Trip planner",
      mobileLabel: "Trips",
      icon: <Route className="size-4 shrink-0" aria-hidden />,
      active: path.startsWith("/owner/trip"),
    },
  ];
  // The app's bottom tabs: Map, Trips, Bookings, Profile. The web keeps its order and
  // reaches the profile from the account menu.
  const [find, bookings, trip] = webNav;
  const nav: ShellNavItem[] = isMobileBuild
    ? [
        find,
        trip,
        bookings,
        {
          id: "profile",
          href: "/owner/profile",
          label: "Profile",
          icon: <UserRound className="size-4 shrink-0" aria-hidden />,
          active: path.startsWith("/owner/profile"),
        },
      ]
    : webNav;

  return (
    <MobileGuard>
      <AppShell
        layout="driver"
        pageTitle={meta.title}
        pageSubtitle={meta.subtitle}
        roleTag="EV owner"
        contextActions={
          path.startsWith("/owner/bookings") ? (
            <Link
              href="/owner"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-burnt px-5 text-sm font-semibold text-white hover:bg-burnt-hover"
            >
              <Compass size={16} />
              Find a charger
            </Link>
          ) : null
        }
        nav={nav}
      >
        <ChargingReminder />
        {children}
      </AppShell>
    </MobileGuard>
  );
}
