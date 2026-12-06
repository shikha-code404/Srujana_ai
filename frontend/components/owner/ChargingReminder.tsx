"use client";

import Link from "next/link";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap } from "@/lib/api";

export default function ChargingReminder() {
  const { data, reload } = useAsync("charging-reminder", () =>
    unwrap(api.GET("/api/v1/reservations/me")),
  );
  useInterval(() => {
    if (document.visibilityState === "visible") reload();
  }, 15_000);
  const active = data?.find((r) => r.reminder);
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
