"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, LogOut, Mail, ShieldCheck, User as UserIcon } from "lucide-react";
import { getInitials, roleLabel, useUser } from "@/hooks/useUser";
import { logout } from "@/lib/auth";
import { go } from "@/lib/navigate";
import { appPath } from "@/lib/target";

async function signOut() {
  await logout();
  // Drops all authenticated state held in memory (a full page load on the web).
  go(appPath("/login"));
}

export default function AccountMenu({
  variant,
}: {
  variant: "sidebar" | "header" | "header-dark";
}) {
  const { data: user, loading } = useUser();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        setProfileOpen(false);
        triggerRef.current?.focus();
      }
    }
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const initials = getInitials(user?.name);
  const displayName = user?.name ?? (loading ? "Loading…" : "Signed in");
  const displayRole = roleLabel(user?.role);

  return (
    <div ref={rootRef} className="relative">
      {variant === "sidebar" ? (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account menu for ${displayName}`}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left transition hover:bg-[#2B3E35] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#526E61] bg-[#2B3E35] text-xs font-bold text-[#FAF7EE]">
              {initials}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold text-[#FAF7EE]">
                {displayName}
              </span>
              <span className="block truncate text-[12px] text-[#C2CDC7]">{displayRole}</span>
            </span>
          </span>
          <ChevronUp
            className={`size-4 shrink-0 text-[#C2CDC7] transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      ) : variant === "header-dark" ? (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account menu for ${displayName}`}
          title={`${displayName} · ${displayRole}`}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#445C51] bg-[#293C34] px-1.5 py-1 text-xs font-bold text-[#FAF7EE] transition hover:bg-[#344B41] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none lg:pr-2.5"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-[#E3EFE8] text-xs font-bold text-[#134D32]">
            {initials}
          </span>
          <span className="hidden max-w-28 truncate text-[13px] font-medium text-[#FAF7EE] lg:inline">
            {displayName}
          </span>
          <ChevronDown
            className={`hidden size-3.5 text-[#C2CDC7] transition-transform lg:block ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account menu for ${displayName}`}
          title={`${displayName} · ${displayRole}`}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex size-10 items-center justify-center rounded-full border border-[#A5CEB9] bg-[#E3EFE8] text-xs font-bold text-[#134D32] transition hover:bg-[#D4E7DC] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
        >
          {initials}
        </button>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Account menu"
          className={`absolute z-50 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-2 text-[#252925] shadow-xl ${
            variant === "sidebar" ? "bottom-full left-0 mb-2" : "top-full right-0 mt-2"
          }`}
        >
          <div className="border-b border-[#D8D0C0] px-2.5 py-2">
            <p className="truncate text-[14px] font-semibold text-[#252925]">{displayName}</p>
            <p className="truncate text-[12px] text-[#5C6158]">
              {user?.username ?? user?.email ?? "—"}
            </p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#A5CEB9] bg-[#E3EFE8] px-2 py-0.5 text-[11px] font-semibold text-[#134D32]">
              <ShieldCheck className="size-3" aria-hidden />
              {displayRole}
            </span>
          </div>

          <div className="mt-1 grid gap-1">
            <button
              type="button"
              role="menuitem"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((v) => !v)}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-medium text-[#252925] transition hover:bg-[#EAE3D3] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
            >
              <UserIcon className="size-4 text-[#5C6158]" aria-hidden />
              <span>{profileOpen ? "Hide profile" : "Profile"}</span>
            </button>

            {user?.role === "driver" && (
              <a
                role="menuitem"
                href={
                  typeof window !== "undefined" && location.pathname.startsWith("/sandbox/")
                    ? "/sandbox/owner/profile"
                    : "/owner/profile"
                }
                className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-muted"
              >
                My vehicle
              </a>
            )}

            {profileOpen && (
              <dl className="mx-1 grid gap-1.5 rounded-lg border border-[#D8D0C0] bg-[#F4F0E7] p-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#5C6158]">Name</dt>
                  <dd className="truncate font-semibold text-[#252925]">{displayName}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex shrink-0 items-center gap-1 text-[#5C6158]">
                    {user?.username ? (
                      <UserIcon className="size-3" aria-hidden />
                    ) : (
                      <Mail className="size-3" aria-hidden />
                    )}
                    {user?.username ? "Username" : "Email"}
                  </dt>
                  <dd className="truncate font-medium text-[#252925]">
                    {user?.username ?? user?.email ?? "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#5C6158]">Role</dt>
                  <dd className="truncate font-medium text-[#252925]">{displayRole}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#5C6158]">Pilot corridor</dt>
                  <dd className="truncate font-medium text-[#252925]">Pune–Mumbai</dd>
                </div>
              </dl>
            )}

            <button
              type="button"
              role="menuitem"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true);
                void signOut();
              }}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold text-[#A62B21] transition hover:bg-[#FCECEB] focus-visible:ring-2 focus-visible:ring-[#A62B21] focus-visible:outline-none disabled:opacity-50"
            >
              <LogOut className="size-4" aria-hidden />
              <span>{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
