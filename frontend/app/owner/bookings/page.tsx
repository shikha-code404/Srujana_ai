"use client";
import { quantity } from "@/lib/format";

import Link from "@/components/WorkspaceLink";
import { useState } from "react";
import { CalendarDays, Clock3, Camera, QrCode as QrIcon, ScanLine, XCircle } from "lucide-react";
import { QrCode } from "@/components/owner/BookingCard";
import { ErrorState, LoadingState } from "@/components/States";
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
import { useRules } from "@/hooks/useRules";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap, type Reservation } from "@/lib/api";
import { formatDay, formatTime, formatRange, formatRupees, words } from "@/lib/format";
import { stationHref } from "@/lib/routes";
import { canScan, scanBayCode } from "@/lib/scan";

function Booking({
  reservation,
  onChange,
  timing,
}: {
  reservation: Reservation;
  onChange: () => void;
  timing: ReturnType<typeof useRules>;
}) {
  const { rules, now } = timing;
  const start = Date.parse(reservation.slot_start);
  const opens = rules ? start - rules.checkin_opens_before_minutes * 60000 : null;
  const closes = rules ? start + rules.grace_minutes * 60000 : null;
  const active = reservation.status === "booked" || reservation.status === "checked_in";
  const staged = reservation.qr_token.startsWith("exhibition-");
  const [showQr, setShowQr] = useState(staged && reservation.status === "booked");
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
    <li
      className={
        active
          ? "overflow-hidden rounded-3xl border border-warm-border bg-paper"
          : "border-b border-warm-border py-5 last:border-0"
      }
    >
      <div className={active ? "bg-pine p-5 text-paper sm:p-6" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={`flex items-center gap-2 text-sm font-semibold ${active ? "text-gold" : "text-muted-ink"}`}
          >
            <CalendarDays size={16} aria-hidden /> {formatDay(reservation.slot_start)}
          </p>
          <StatusChip status={reservation.status} />
        </div>
        <Link
          href={stationHref(reservation.station_id)}
          className={`mt-2 block break-words underline-offset-4 hover:underline ${active ? "font-serif text-4xl leading-tight" : "text-lg font-semibold"}`}
        >
          {reservation.station_name}
        </Link>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm tabular-nums">
          <Clock3 size={15} aria-hidden />
          {formatRange(reservation.slot_start, reservation.slot_end)} IST
          <span>· Bay {reservation.charger_code}</span>
        </p>
      </div>
      <div className={active ? "grid gap-4 p-5 sm:p-6" : "mt-2 grid gap-2"}>
        {reservation.status === "booked" && opens !== null && closes !== null && (
          <p className="font-semibold text-teal-ink" role="status">
            {now < opens
              ? "Check-in opens at " + formatTime(opens) + " IST"
              : now <= closes
                ? "Check in by " + formatTime(closes) + " IST"
                : "Check-in window closed"}
          </p>
        )}
        <p className="text-sm text-muted-ink">
          {staged ? (
            "No deposit required"
          ) : (
            <>
              Test deposit {formatRupees(reservation.deposit_amount)}
              {reservation.deposit_status && " · " + words(reservation.deposit_status)}
              {active && reservation.deposit_status === "held" && " · credited when charging ends"}
            </>
          )}
        </p>
        {reservation.bill && (
          <section className="grid gap-1 rounded-xl bg-limestone p-3 text-sm tabular-nums">
            <strong>Final charging bill · {quantity(reservation.bill.energy_kwh)} kWh</strong>
            <p>
              Full bill {formatRupees(reservation.bill.total)} · Deposit applied{" "}
              {formatRupees(reservation.bill.deposit_applied)}
            </p>
            {reservation.bill.deposit_returned > 0 && (
              <p>Unused deposit returned {formatRupees(reservation.bill.deposit_returned)}</p>
            )}
            <strong>Balance due {formatRupees(reservation.bill.balance_due)}</strong>
            <p className="text-xs text-muted-ink">Simulated billing · no real money</p>
          </section>
        )}
        {reservation.status === "booked" && (
          <>
            <div className="flex flex-wrap gap-2 [&_button]:min-h-11 [&_button]:rounded-full">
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
              ` · target ${quantity(reservation.charging_plan.energy_kwh)} kWh`}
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
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this booking?</DialogTitle>
            <DialogDescription>
              {staged
                ? "This will release the bay. No deposit was taken."
                : "The deposit is refunded if the slot has not started yet. After that it is kept."}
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

  const timing = useRules();
  const upcoming = (
    data?.filter((r) => r.status === "booked" || r.status === "checked_in") ?? []
  ).sort((a, b) => Date.parse(a.slot_start) - Date.parse(b.slot_start));
  const past = (data?.filter((r) => r.status !== "booked" && r.status !== "checked_in") ?? []).sort(
    (a, b) => Date.parse(b.slot_start) - Date.parse(a.slot_start),
  );

  return (
    <div className="grid gap-6">
      {loading && <LoadingState label="Loading bookings…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <section className="grid justify-items-center gap-4 rounded-3xl bg-limestone px-6 py-16 text-center">
          <CalendarDays size={36} className="text-burnt" aria-hidden />
          <h2 className="font-serif text-4xl font-normal">No bookings yet</h2>
          <p className="max-w-sm text-muted-ink">
            Reserve a bay to get a QR pass and see when check-in opens.
          </p>
          <Link
            href="/owner/trip"
            className="font-semibold text-burnt underline underline-offset-4"
          >
            Plan a trip
          </Link>
        </section>
      )}

      <div
        className={
          upcoming.length && past.length
            ? "grid min-w-0 items-start gap-8 lg:grid-cols-[1.3fr_1fr]"
            : "grid max-w-3xl"
        }
      >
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
                <Booking timing={timing} key={r.id} reservation={r} onChange={reload} />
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
            <ul className="grid">
              {past.map((r) => (
                <Booking timing={timing} key={r.id} reservation={r} onChange={reload} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
