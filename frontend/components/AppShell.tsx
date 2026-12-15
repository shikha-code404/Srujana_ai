"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Compass, Zap } from "lucide-react";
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
  const path = usePathname();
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

    return (
      <div className="flex min-h-dvh w-full flex-col bg-[#F4F0E7] text-[#252925]">
        {/* Desktop Dark Pine Top Bar + Mobile Single-Row Task & Avatar Header */}
        <header className="sticky top-0 z-30 border-b border-[#32463D] bg-[#1E2C26] text-[#FAF7EE]">
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:gap-6">
              <Link
                href="/"
                className="flex shrink-0 items-center gap-2 rounded-lg p-0.5 focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-[#A13E22] text-white">
                  <Zap className="size-4" aria-hidden />
                </span>
                <span className="hidden font-heading text-[16px] font-bold tracking-tight text-[#FAF7EE] lg:inline">
                  EVConnect
                </span>
              </Link>

              {/* Mobile Current Task Title inside the single top row */}
              <div className="min-w-0 lg:hidden">
                <h1 className="truncate text-[18px] leading-tight font-bold tracking-tight text-[#FAF7EE]">
                  {pageTitle}
                </h1>
              </div>

              {/* Desktop Top Navigation Tabs */}
              <nav aria-label="Driver navigation" className="hidden items-center gap-1 lg:flex">
                {nav.map((item) => {
                  const active = isItemActive(item);
                  return (
                    <Link
                      key={item.id}
                      href={item.href ?? "/owner"}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-[14px] transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none ${
                        active
                          ? "bg-[#2B3E35] font-semibold text-[#FAF7EE]"
                          : "font-medium text-[#C2CDC7] hover:bg-[#293C34] hover:text-[#FAF7EE]"
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="hidden rounded-full border border-[#3E554B] bg-[#293C34] px-2.5 py-0.5 text-[11px] font-medium text-[#C2CDC7] xl:inline-flex">
                {roleTag}
              </span>
              <AccountMenu variant="header-dark" />
            </div>
          </div>
        </header>

        {/* Desktop Subheader Context Strip */}
        <div className="hidden border-b border-[#D8D0C0] bg-[#FFFCF6] px-6 py-3 lg:block">
          <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-[26px] leading-[1.2] font-bold tracking-tight text-[#252925]">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="mt-0.5 truncate text-[13px] text-[#5C6158]">{pageSubtitle}</p>
              )}
            </div>
            {contextActions && (
              <div className="flex flex-wrap items-center gap-2">{contextActions}</div>
            )}
          </div>
        </div>

        {/* Driver Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:p-6 lg:pb-6">
          {children}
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
              <Link
                key={item.id}
                href={item.href ?? "/owner"}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[12px] transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none ${
                  active
                    ? "bg-[#FAF0E1] font-semibold text-[#A13E22]"
                    : "font-medium text-[#5C6158]"
                }`}
              >
                {item.icon}
                <span className="truncate">{item.mobileLabel ?? item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full bg-[#F4F0E7] text-[#252925]">
      {/* Desktop Dark Pine Sidebar (228 px) */}
      <aside
        aria-label="Workspace sidebar"
        className="z-30 hidden w-[228px] shrink-0 flex-col justify-between border-r border-[#32463D] bg-[#1E2C26] text-[#FAF7EE] lg:sticky lg:top-0 lg:flex lg:h-dvh"
      >
        <div className="flex flex-col gap-5 p-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg p-1 focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#A13E22] text-white">
              <Zap className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <span className="block font-heading text-[16px] font-bold tracking-tight text-[#FAF7EE]">
                EVConnect
              </span>
              <span className="block truncate text-[12px] text-[#C2CDC7]">{roleTag}</span>
            </div>
          </Link>

          <nav aria-label="Sidebar navigation" className="grid gap-1">
            {nav.map((item) => {
              const active = isItemActive(item);
              const baseClass = `relative flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 text-[14px] transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none ${
                active
                  ? "bg-[#2B3E35] font-semibold text-[#FAF7EE]"
                  : "font-medium text-[#C2CDC7] hover:bg-[#293C34] hover:text-[#FAF7EE]"
              }`;
              const indicator = active ? (
                <span
                  aria-hidden
                  className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[#A13E22]"
                />
              ) : null;

              if (item.href) {
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={baseClass}
                  >
                    {indicator}
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "location" : undefined}
                  onClick={item.onClick}
                  className={baseClass}
                >
                  {indicator}
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {/* Planning area shown ONLY to users with planner/admin permissions */}
            {canPlan && !path.startsWith("/planner") && (
              <div className="mt-3 border-t border-[#32463D] pt-3">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#9FB0A7]">
                  Planning
                </p>
                <Link
                  href="/planner"
                  className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium text-[#C2CDC7] transition-colors hover:bg-[#293C34] hover:text-[#FAF7EE]"
                >
                  <Compass className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">Infrastructure planning</span>
                </Link>
              </div>
            )}
          </nav>
        </div>

        <div className="border-t border-[#32463D] p-3">
          <AccountMenu variant="sidebar" />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Dark Pine Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#32463D] bg-[#1E2C26] px-4 py-2 text-[#FAF7EE] lg:hidden">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#A13E22] text-white">
              <Zap className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <span className="block truncate font-heading text-[15px] font-bold text-[#FAF7EE]">
                EVConnect
              </span>
              <span className="block truncate text-[11px] text-[#C2CDC7]">{roleTag}</span>
            </div>
          </Link>
          <AccountMenu variant="header-dark" />
        </header>

        {/* Unified Workspace Context Header */}
        <div className="border-b border-[#D8D0C0] bg-[#FFFCF6] px-4 py-3 lg:px-6 lg:py-4">
          <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-[22px] leading-[1.2] font-bold tracking-tight text-[#252925] lg:text-[30px]">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="mt-0.5 truncate text-[13px] text-[#5C6158]">{pageSubtitle}</p>
              )}
            </div>
            {contextActions && (
              <div className="flex flex-wrap items-center gap-2">{contextActions}</div>
            )}
          </div>
        </div>

        {/* Workspace Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:p-6 lg:pb-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-[#D8D0C0] bg-[#FFFCF6]/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
      >
        {nav.map((item) => {
          const active = isItemActive(item);
          const itemClass = `flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[12px] transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none ${
            active ? "bg-[#FAF0E1] font-semibold text-[#A13E22]" : "font-medium text-[#5C6158]"
          }`;
          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={itemClass}
              >
                {item.icon}
                <span className="truncate">{item.mobileLabel ?? item.label}</span>
              </Link>
            );
          }
          return (
            <button key={item.id} type="button" onClick={item.onClick} className={itemClass}>
              {item.icon}
              <span className="truncate">{item.mobileLabel ?? item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
