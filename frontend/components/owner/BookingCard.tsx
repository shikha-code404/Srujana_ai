import { QRCodeSVG } from "qrcode.react";
import Link from "@/components/WorkspaceLink";
import { ArrowRight, QrCode as QrIcon } from "lucide-react";
import StatusChip from "@/components/StatusChip";
import type { Reservation } from "@/lib/api";
import { formatDay, formatRange, formatRupees } from "@/lib/format";

export function QrCode({ reservation }: { reservation: Reservation }) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#D8D0C0] bg-white p-5">
      <QRCodeSVG value={reservation.qr_token} size={184} title="Booking QR code" />
      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C6158]">
        <QrIcon className="size-3.5 text-[#A13E22]" aria-hidden />
        <span>Show this pass at charger {reservation.charger_code} to check in</span>
      </p>
    </div>
  );
}

export default function BookingConfirmation({
  reservation,
  tariffPerKwh,
}: {
  reservation: Reservation;
  tariffPerKwh?: number | null;
}) {
  return (
    <section
      aria-live="polite"
      className="relative overflow-hidden rounded-xl border border-[#D8D0C0] bg-[#FFFCF6]"
    >
      {/* Ticket Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#D8D0C0] bg-[#1E2C26] p-4 text-[#FAF7EE] sm:px-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#E6BE94]">
            Charging pass
          </p>
          <h2 className="text-xl font-bold text-[#FAF7EE]">Booking confirmed</h2>
        </div>
        <StatusChip status={reservation.status} />
      </div>

      {/* Ticket Metadata */}
      <div className="p-4 sm:p-5">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-xs text-[#5C6158]">Station &amp; charger</dt>
            <dd className="font-bold text-[#252925]">
              {reservation.station_name} · {reservation.charger_code}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C6158]">Time (IST)</dt>
            <dd className="font-medium text-[#252925] tabular-nums">
              {formatDay(reservation.slot_start)},{" "}
              {formatRange(reservation.slot_start, reservation.slot_end)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C6158]">Tariff</dt>
            <dd className="font-medium text-[#252925] tabular-nums">
              {(reservation.charging_plan?.price_per_kwh ?? tariffPerKwh) != null
                ? `${formatRupees(reservation.charging_plan?.price_per_kwh ?? tariffPerKwh!)}/kWh`
                : "See station"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C6158]">Test deposit</dt>
            <dd className="font-medium text-[#252925] tabular-nums">
              {formatRupees(reservation.deposit_amount)} · applied to the final bill (simulated)
            </dd>
          </div>
        </dl>
        {reservation.charging_plan && (
          <p className="mt-3 text-sm">
            Reserved {reservation.charging_plan.reserved_minutes} min
            {reservation.charging_plan.charging_minutes != null &&
              ` · estimated charging ${reservation.charging_plan.charging_minutes} min + return buffer`}
            {reservation.charging_plan.estimated_cost != null &&
              ` · estimated charging bill ${formatRupees(reservation.charging_plan.estimated_cost)} before the deposit credit`}
          </p>
        )}
      </div>

      {/* Perforated Ticket Tear Line */}
      <div className="relative flex items-center px-4">
        <span
          aria-hidden
          className="absolute -left-2.5 size-5 rounded-full border border-[#D8D0C0] bg-[#F4F0E7]"
        />
        <div className="w-full border-t border-dashed border-[#D8D0C0]" />
        <span
          aria-hidden
          className="absolute -right-2.5 size-5 rounded-full border border-[#D8D0C0] bg-[#F4F0E7]"
        />
      </div>

      {/* Ticket QR Stub */}
      <div className="grid gap-4 p-4 sm:p-5">
        <QrCode reservation={reservation} />
        <Link
          href="/owner/bookings"
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#A13E22] px-4 text-sm font-semibold text-white transition hover:bg-[#88331B]"
        >
          <span>Go to My bookings</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
