import type { ChargerStatus, ReservationStatus } from "@/lib/api";
import { words } from "@/lib/format";
import { AlertTriangle, CheckCircle2, Clock, WifiOff, XCircle, Zap } from "lucide-react";

type StatusMeta = {
  style: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label?: string;
};

const META: Record<ChargerStatus | ReservationStatus, StatusMeta> = {
  available: {
    style: "bg-[#E3EFE8] text-[#134D32] border-[#A5CEB9]",
    icon: CheckCircle2,
    label: "Available",
  },
  charging: {
    style: "bg-[#1E2C26] text-[#FAF7EE] border-[#1E2C26]",
    icon: Zap,
    label: "In use",
  },
  occupied: {
    style: "bg-[#FAF0E1] text-[#8F3F08] border-[#E6BE94]",
    icon: Clock,
    label: "Awaiting bay release",
  },
  reserved: {
    style: "bg-[#FAF0E1] text-[#8F3F08] border-[#E6BE94]",
    icon: Clock,
    label: "Reserved",
  },
  faulty: {
    style: "bg-[#FCECEB] text-[#A62B21] border-[#E5B2AE]",
    icon: AlertTriangle,
    label: "Faulted",
  },
  offline: {
    style: "bg-[#EAE3D3] text-[#5C6158] border-[#D8D0C0]",
    icon: WifiOff,
    label: "Offline",
  },
  booked: {
    style: "bg-[#E3EFE8] text-[#134D32] border-[#A5CEB9]",
    icon: CheckCircle2,
    label: "Booked",
  },
  checked_in: {
    style: "bg-[#1E2C26] text-[#FAF7EE] border-[#1E2C26]",
    icon: Zap,
    label: "In use",
  },
  completed: {
    style: "bg-[#EAE3D3] text-[#5C6158] border-[#D8D0C0]",
    icon: CheckCircle2,
    label: "Completed",
  },
  expired: {
    style: "bg-[#FCECEB] text-[#A62B21] border-[#E5B2AE]",
    icon: XCircle,
    label: "Expired",
  },
  cancelled: {
    style: "bg-[#FCECEB] text-[#A62B21] border-[#E5B2AE]",
    icon: XCircle,
    label: "Cancelled",
  },
};

export default function StatusChip({ status }: { status: ChargerStatus | ReservationStatus }) {
  const { style, icon: Icon, label } = META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums ${style}`}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span>{label ?? words(status)}</span>
    </span>
  );
}
