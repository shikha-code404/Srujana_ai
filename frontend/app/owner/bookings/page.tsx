"use client";

import Link from "next/link";
import { useState } from "react";
import { Camera, QrCode as QrIcon, ScanLine, XCircle } from "lucide-react";
import { QrCode } from "@/components/owner/BookingCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import StatusChip from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap, type Reservation } from "@/lib/api";
import { formatDay, formatRange, formatRupees, words } from "@/lib/format";
import { stationHref } from "@/lib/routes";
import { canScan, scanBayCode } from "@/lib/scan";

function Booking({ reservation, onChange }: { reservation: Reservation; onChange: () => void }) {
  const [showQr, setShowQr] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const path = { reservation_id: reservation.id };

  async function act(request: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await request();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setConfirming(false);
      onChange();
    }
  }
  const cancel = () =>
    act(() =>
      unwrap(api.POST("/api/v1/reservations/{reservation_id}/cancel", { params: { path } })),
    );
  const checkIn = () =>
    act(() =>
      unwrap(
        api.POST("/api/v1/reservations/{reservation_id}/check-in", {
          params: { path },
          body: { qr_token: reservation.qr_token },
        }),
      ),
    );
  // In the app: scan the QR printed at the bay. The backend checks it is the booked charger.
  const scanAndCheckIn = () =>
    act(async () => {
      const bayCode = await scanBayCode();
      if (bayCode === null) return; // scanner closed
      await unwrap(
        api.POST("/api/v1/reservations/{reservation_id}/check-in", {
          params: { path },
          body: { bay_code: bayCode },
        }),
      );
    });

  return (
    <li className="grid gap-3 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <Link
            href={stationHref(reservation.station_id)}
            className="font-heading text-base font-bold text-[#252925] underline-offset-4 hover:text-[#A13E22] hover:underline"
          >
            {reservation.station_name}
          </Link>
          <p className="text-sm font-medium text-[#252925] tabular-nums">
            {formatDay(reservation.slot_start)},{" "}
            {formatRange(reservation.slot_start, reservation.slot_end)} IST
          </p>
          <p className="text-xs text-[#5C6158] tabular-nums">
            Charger {reservation.charger_code} · deposit {formatRupees(reservation.deposit_amount)}
            {reservation.deposit_status && ` (${words(reservation.deposit_status)})`}
          </p>
        </div>
        <StatusChip status={reservation.status} />
      </div>

      {reservation.status === "booked" && (
        <>
          <div className="flex flex-wrap gap-2">
            {canScan() && (
              <Button size="sm" loading={busy} disabled={busy} onClick={scanAndCheckIn}>
                <Camera className="size-4" aria-hidden />
                <span>Scan charger QR</span>
              </Button>
            )}
            <Button
              size="sm"
              variant={canScan() ? "outline" : undefined}
              loading={!canScan() && busy}
              disabled={busy}
              onClick={checkIn}
            >
              <ScanLine className="size-4" aria-hidden />
              <span>{canScan() ? "Check in without scanning" : "Simulate QR scan"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-expanded={showQr}
              onClick={() => setShowQr(!showQr)}
            >
              <QrIcon className="size-4" aria-hidden />
              <span>{showQr ? "Hide QR" : "Show QR"}</span>
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              <XCircle className="size-4" aria-hidden />
              <span>Cancel</span>
            </Button>
          </div>
          {showQr && <QrCode reservation={reservation} />}
        </>
      )}

      {reservation.reminder && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
        >
          {reservation.reminder}
        </p>
      )}
      {reservation.charging_plan && (
        <p className="text-xs text-muted-foreground">
          Reserved {reservation.charging_plan.reserved_minutes} min
          {reservation.charging_plan.energy_kwh != null &&
            ` · target ${reservation.charging_plan.energy_kwh} kWh`}
          {reservation.charging_plan.estimated_cost != null &&
            ` · estimated charging ${formatRupees(reservation.charging_plan.estimated_cost)}`}
          {` · booked tariff ${formatRupees(reservation.charging_plan.price_per_kwh)}/kWh`}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-[#FCECEB] px-3 py-2 text-sm text-[#A62B21]">
          {error}
        </p>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this booking?</DialogTitle>
            <DialogDescription>
              The deposit is refunded if the slot has not started yet. After that it is kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep booking
            </Button>
            <Button variant="destructive-solid" loading={busy} disabled={busy} onClick={cancel}>
              Yes, cancel it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

export default function Bookings() {
  const { data, error, loading, reload } = useAsync("bookings", () =>
    unwrap(api.GET("/api/v1/reservations/me")),
  );
  useInterval(reload, 15_000);

  const upcoming = data?.filter((r) => r.status === "booked" || r.status === "checked_in") ?? [];
  const past = data?.filter((r) => r.status !== "booked" && r.status !== "checked_in") ?? [];

  return (
    <div className="grid gap-6">
      {loading && <LoadingState label="Loading bookings…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState>
          No bookings yet.{" "}
          <Link href="/owner" className="font-semibold text-[#A13E22] underline">
            Find a charger
          </Link>
        </EmptyState>
      )}

      {upcoming.length > 0 && (
        <section className="grid gap-3">
          <div className="flex items-center justify-between border-b border-[#D8D0C0] pb-2">
            <h2 className="text-lg font-bold text-[#252925]">Upcoming &amp; active</h2>
            <span className="text-xs font-medium text-[#5C6158] tabular-nums">
              {upcoming.length} {upcoming.length === 1 ? "pass" : "passes"}
            </span>
          </div>
          <ul className="grid gap-3">
            {upcoming.map((r) => (
              <Booking key={r.id} reservation={r} onChange={reload} />
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section className="grid gap-3">
          <div className="flex items-center justify-between border-b border-[#D8D0C0] pb-2">
            <h2 className="text-lg font-bold text-[#252925]">Past activity</h2>
            <span className="text-xs font-medium text-[#5C6158] tabular-nums">{past.length}</span>
          </div>
          <ul className="grid gap-3">
            {past.map((r) => (
              <Booking key={r.id} reservation={r} onChange={reload} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
