import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import StatusChip from "@/components/StatusChip";
import type { Reservation } from "@/lib/api";
import { formatDay, formatRange, formatRupees } from "@/lib/format";

export function QrCode({ reservation }: { reservation: Reservation }) {
  return (
    <div className="flex justify-center rounded-xl border bg-white p-4">
      <QRCodeSVG value={reservation.qr_token} size={180} title="Booking QR code" />
    </div>
  );
}

export default function BookingConfirmation({ reservation }: { reservation: Reservation }) {
  return (
    <section
      aria-live="polite"
      className="grid gap-3 rounded-xl border-2 border-mint bg-mint/30 p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-xl">Booking confirmed</h2>
        <StatusChip status={reservation.status} />
      </div>
      <p className="text-sm">
        <strong>{reservation.station_name}</strong> · charger {reservation.charger_code}
        <br />
        {formatDay(reservation.slot_start)},{" "}
        {formatRange(reservation.slot_start, reservation.slot_end)}
        <br />
        Test deposit {formatRupees(reservation.deposit_amount)} (no real money)
      </p>
      <QrCode reservation={reservation} />
      <p className="text-center text-xs">Show this code at the charger to check in.</p>
      <Link
        href="/owner/bookings"
        className="rounded-lg bg-foreground px-4 py-3 text-center text-sm font-medium text-background"
      >
        Go to My bookings
      </Link>
    </section>
  );
}
