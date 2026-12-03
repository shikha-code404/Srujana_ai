import type { ChargerStatus, ReservationStatus } from "@/lib/api";
import { words } from "@/lib/format";

const STYLES: Record<ChargerStatus | ReservationStatus, string> = {
  available: "bg-mint text-mint-ink border-mint",
  charging: "bg-foreground text-background border-foreground",
  reserved: "border-foreground",
  faulty: "border-danger text-danger",
  offline: "bg-muted text-muted-foreground border-transparent",
  booked: "bg-mint text-mint-ink border-mint",
  checked_in: "bg-foreground text-background border-foreground",
  completed: "bg-muted border-transparent",
  expired: "border-danger text-danger",
  cancelled: "border-danger text-danger",
};

export default function StatusChip({ status }: { status: ChargerStatus | ReservationStatus }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap capitalize ${STYLES[status]}`}
    >
      {status === "available" ? "free" : words(status)}
    </span>
  );
}
