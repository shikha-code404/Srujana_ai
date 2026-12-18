"use client";

import Link from "@/components/WorkspaceLink";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

import BrandLink from "@/components/BrandLink";
import AccountMenu from "@/components/AccountMenu";
import { ErrorState, LoadingState } from "@/components/States";
import { useUser } from "@/hooks/useUser";

const VehicleForm = dynamic(() => import("@/components/owner/VehicleForm"), {
  loading: () => <LoadingState label="Loading vehicle setup…" />,
});

export type ShellNavItem = {
  id: string;
  href?: string;
  label: string;
  mobileLabel?: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
};

export default function AppShell({
  layout = "operator",
  pageTitle,
  pageSubtitle,
  roleTag,
  nav,
  contextActions,
  children,
}: {
  layout?: "driver" | "operator";
  pageTitle: string;
  pageSubtitle?: string;
  roleTag: string;
  nav: ShellNavItem[];
  contextActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname().replace(/^\/sandbox/, "");
  const { data: user, loading, error, reload } = useUser();
  const canPlan = user?.role === "planner" || user?.role === "admin";

  function isItemActive(item: ShellNavItem): boolean {
    if (item.active !== undefined) return item.active;
    if (!item.href) return false;
    return path === item.href;
  }

  if (layout === "driver") {
    if (loading) return <LoadingState label="Loading your profile…" />;
    if (error) return <ErrorState message={error} onRetry={reload} />;
    if (user?.needs_vehicle) return <VehicleForm onComplete={reload} />;
  }
  return (
    <div className="min-h-dvh bg-paper text-pine">
      <header className="sticky top-0 z-30 border-b border-warm-border bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-10 lg:h-18 lg:px-16">
          <BrandLink />
          <nav
            aria-label={layout === "driver" ? "Driver navigation" : roleTag}
            className="hidden gap-1 lg:flex"
          >
            {nav.map((item) => (
              <NavAction
                item={item}
                key={item.id}
                aria-current={isItemActive(item) ? "page" : undefined}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 xl:px-5 text-sm font-semibold hover:bg-limestone aria-[current=page]:bg-pine aria-[current=page]:text-paper"
              >
                {item.icon}
                {item.label}
              </NavAction>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {layout === "driver" ? (
              <Link
                href="/owner/profile"
                className="hidden text-sm font-semibold hover:text-burnt sm:block"
              >
                My vehicle
              </Link>
            ) : canPlan && !path.startsWith("/planner") ? (
              <Link className="text-sm font-semibold" href="/planner">
                Planner
              </Link>
            ) : (
              <span className="hidden xl:block text-sm text-muted-ink">{roleTag}</span>
            )}
            <AccountMenu variant="header" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1360px] px-5 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-10 lg:px-16 lg:pt-8 lg:pb-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
          <div>
            <h1 className="font-serif text-[2.65rem] leading-none font-normal tracking-tight sm:text-6xl">
              {pageTitle.split(" ").slice(0, -1).join(" ")}{" "}
              <em className="text-burnt">{pageTitle.split(" ").at(-1)}</em>
            </h1>
            {pageSubtitle && <p className="mt-2 text-sm text-muted-ink">{pageSubtitle}</p>}
          </div>
          {contextActions}
        </div>
        {children}
        <footer className="mt-10 border-t border-warm-border pt-4 text-sm text-muted-ink">
          EVConnect pilot · This preview includes simulated bookings, charging activity, stations
          and tariffs. Deposits use test payments.
        </footer>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-[#D8D0C0] bg-[#FFFCF6]/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
      >
        {nav.map((item) => {
          const active = isItemActive(item);
          return (
            <NavAction
              item={item}
              key={item.id}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[12px] transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none ${
                active ? "bg-[#FAF0E1] font-semibold text-[#A13E22]" : "font-medium text-[#5C6158]"
              }`}
            >
              {item.icon}
              <span className="truncate">{item.mobileLabel ?? item.label}</span>
            </NavAction>
          );
        })}
      </nav>
    </div>
  );
}

function NavAction({
  item,
  children,
  ...props
}: {
  item: ShellNavItem;
  children: React.ReactNode;
  className: string;
  "aria-current"?: "page";
}) {
  return item.href ? (
    <Link href={item.href} {...props}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={item.onClick} {...props}>
      {children}
    </button>
  );
}
