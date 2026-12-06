"use client";

import { usePathname } from "next/navigation";
import { CalendarCheck, Compass, Route } from "lucide-react";
import AppShell, { type ShellNavItem } from "@/components/AppShell";
import ChargingReminder from "@/components/owner/ChargingReminder";

function pageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith("/owner/stations/")) {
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
  const path = usePathname();
  const meta = pageMeta(path);

  const nav: ShellNavItem[] = [
    {
      id: "find",
      href: "/owner",
      label: "Find chargers",
      mobileLabel: "Find",
      icon: <Compass className="size-4 shrink-0" aria-hidden />,
      active: path === "/owner" || path.startsWith("/owner/stations/"),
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

  return (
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
  );
}
