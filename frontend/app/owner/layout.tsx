"use client";

import { usePathname } from "next/navigation";
import { CalendarCheck, Compass, Route, UserRound } from "lucide-react";
import AppShell, { type ShellNavItem } from "@/components/AppShell";
import ChargingReminder from "@/components/owner/ChargingReminder";
import MobileGuard from "@/components/mobile/MobileGuard";
import { isStationPath } from "@/lib/routes";
import { isMobileBuild } from "@/lib/target";

function pageMeta(pathname: string): { title: string; subtitle: string } {
  if (isStationPath(pathname)) {
    return { title: "Station details", subtitle: "Live charger status & slot reservation" };
  }
  if (pathname.startsWith("/owner/bookings")) {
    return { title: "My bookings", subtitle: "Upcoming QR passes & past activity (IST)" };
  }
  if (pathname.startsWith("/owner/trip")) {
    return { title: "Trip planner", subtitle: "Pune journeys & intercity charging stops" };
  }
  return { title: "Find chargers", subtitle: "Pune & Pune–Mumbai expressway" };
}

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  // The mobile export uses trailing slashes; compare without them.
  const path = usePathname().replace(/(.)\/$/, "$1");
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
        nav={nav}
      >
        <ChargingReminder />
        {children}
      </AppShell>
    </MobileGuard>
  );
}
