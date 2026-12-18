"use client";

import Link from "@/components/WorkspaceLink";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Ticket } from "lucide-react";
import { formatTime } from "@/lib/format";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap } from "@/lib/api";

export default function ChargingReminder() {
  const path = usePathname().replace(/^\/sandbox/, "");
  const { data, reload } = useAsync("charging-reminder", () =>
    unwrap(api.GET("/api/v1/reservations/me")),
  );
  useInterval(() => {
    if (document.visibilityState === "visible") reload();
  }, 15_000);
  const active = data?.find((r) => r.reminder);
  const pass = data?.find((r) => r.status === "booked" && r.qr_token.startsWith("exhibition-"));
  if (!active && pass && path.replace(/\/$/, "") === "/owner") {
    return (
      <Link
        href="/owner/bookings"
        className="mb-4 flex min-h-12 items-center gap-3 rounded-2xl border border-avail-border bg-avail-soft px-4 py-3 text-sm text-teal-ink hover:underline"
      >
        <Ticket className="size-5 shrink-0" aria-hidden />
        <span className="flex-1">
          <strong>Upcoming booking</strong> · {pass.station_name} · {formatTime(pass.slot_start)}{" "}
          IST
        </span>
        <span className="flex items-center gap-1 font-semibold">
          View QR <ArrowUpRight size={16} />
        </span>
      </Link>
    );
  }
  if (!active) return null;
  return (
    <aside
      role="status"
      className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <strong>
        {active.station_name} · {active.charger_code}
      </strong>
      <p>{active.reminder}</p>
      <Link
        href="/owner/bookings"
        className="inline-flex min-h-11 items-center font-semibold underline"
      >
        View charging booking
      </Link>
    </aside>
  );
}
