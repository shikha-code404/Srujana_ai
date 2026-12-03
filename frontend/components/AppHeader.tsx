"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

type NavItem = { href: string; label: string };

async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  // A full page load on purpose: it drops everything held in memory for this user.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

export default function AppHeader({ title, nav = [] }: { title: string; nav?: NavItem[] }) {
  const path = usePathname();
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <Link href="/" className="font-heading text-lg font-bold">
            EVConnect
          </Link>
          <p className="truncate text-xs text-muted-foreground">{title} · sample data</p>
        </div>
        <Button variant="outline" size="lg" onClick={logout}>
          Log out
        </Button>
      </div>
      {nav.length > 0 && (
        <nav className="mx-auto flex w-full max-w-6xl gap-2 px-4 pb-3">
          {nav.map((item) => {
            const active = path === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex-auto rounded-lg border px-2 py-2 text-center text-sm font-medium whitespace-nowrap sm:flex-none sm:px-3 ${
                  active ? "border-mint bg-mint text-mint-ink" : ""
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
