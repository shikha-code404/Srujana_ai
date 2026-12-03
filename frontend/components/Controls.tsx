"use client";

import { RotateCcw } from "lucide-react";

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "default",
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "default";
}) {
  const height = size === "sm" ? "min-h-9 px-3 text-[13px]" : "min-h-[42px] px-3.5 text-[14px]";
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-lg border border-[#D8D0C0] bg-[#EAE3D3] p-1"
    >
      {options.map(([key, text]) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(key)}
            className={`${height} flex-1 rounded-[6px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:ring-offset-1 focus-visible:outline-none sm:flex-none ${
              active
                ? "bg-[#1E2C26] text-[#FAF7EE]"
                : "text-[#5C6158] hover:bg-[#FFFCF6]/80 hover:text-[#252925]"
            }`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

export function LiveBadge({
  connected,
  liveText = "Live",
  offlineText = "Reconnecting…",
}: {
  connected: boolean;
  liveText?: string;
  offlineText?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
        connected
          ? "border-[#A5CEB9] bg-[#E3EFE8] text-[#134D32]"
          : "border-[#E6BE94] bg-[#FAF0E1] text-[#8F3F08]"
      }`}
    >
      <span
        aria-hidden
        className={`size-2 rounded-full ${connected ? "bg-[#1B6B46]" : "animate-pulse bg-[#B85D14]"}`}
      />
      <span>{connected ? liveText : offlineText}</span>
    </span>
  );
}

export function DataScopeBadge({
  tone = "neutral",
  children,
}: {
  tone?: "verified" | "sample" | "unavailable" | "neutral";
  children: React.ReactNode;
}) {
  const styles: Record<typeof tone, string> = {
    verified: "border-[#A5CEB9] bg-[#E3EFE8] text-[#134D32]",
    sample: "border-[#E6BE94] bg-[#FAF0E1] text-[#8F3F08]",
    unavailable: "border-dashed border-[#D8D0C0] bg-[#EAE3D3] text-[#5C6158]",
    neutral: "border-[#D8D0C0] bg-[#EAE3D3] text-[#5C6158]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function ResetFiltersButton({ count, onReset }: { count: number; onReset: () => void }) {
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={onReset}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] px-3 text-[13px] font-medium text-[#252925] transition hover:bg-[#EAE3D3] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
    >
      <RotateCcw className="size-3.5" aria-hidden />
      <span>Clear ({count})</span>
    </button>
  );
}
