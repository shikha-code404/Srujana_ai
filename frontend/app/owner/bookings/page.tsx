"use client";

import Link from "next/link";
import { useState } from "react";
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

  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={`/owner/stations/${reservation.station_id}`}
            className="font-heading font-bold underline-offset-4 hover:underline"
          >
            {reservation.station_name}
          </Link>
          <p className="text-sm">
            {formatDay(reservation.slot_start)},{" "}
            {formatRange(reservation.slot_start, reservation.slot_end)}
          </p>
          <p className="text-sm text-muted-foreground">
            Charger {reservation.charger_code} · deposit {formatRupees(reservation.deposit_amount)}
            {reservation.deposit_status && ` (${words(reservation.deposit_status)})`}
          </p>
        </div>
        <StatusChip status={reservation.status} />
      </div>
      {reservation.status === "booked" && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button className="h-10" disabled={busy} onClick={checkIn}>
              Simulate QR scan
            </Button>
            <Button
              variant="outline"
              className="h-10"
              aria-expanded={showQr}
              onClick={() => setShowQr(!showQr)}
            >
              {showQr ? "Hide QR" : "Show QR"}
            </Button>
            <Button
              variant="outline"
              className="h-10 text-danger"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Cancel
            </Button>
          </div>
          {showQr && <QrCode reservation={reservation} />}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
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
            <Button variant="outline" className="h-10" onClick={() => setConfirming(false)}>
              Keep booking
            </Button>
            <Button className="h-10" disabled={busy} onClick={cancel}>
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

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl">My bookings</h1>
      {loading && <LoadingState label="Loading bookings…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState>
          No bookings yet.{" "}
          <Link href="/owner" className="underline">
            Find a charger
          </Link>
        </EmptyState>
      )}
      <ul className="grid gap-3">
        {data?.map((r) => (
          <Booking key={r.id} reservation={r} onChange={reload} />
        ))}
      </ul>
    </div>
  );
}
