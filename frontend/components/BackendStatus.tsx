"use client";

import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";

export default function BackendStatus() {
  const { data, error, loading } = useAsync("health", () => unwrap(api.GET("/api/v1/health")));
  const ok = data?.status === "ok";
  const color = loading ? "bg-[#5C6158]/50" : ok ? "bg-[#1B6B46]" : "bg-[#A62B21]";
  const label = loading
    ? "Checking network…"
    : error
      ? "Network unreachable"
      : ok
        ? "Corridor online"
        : `Degraded (db: ${data?.db}, redis: ${data?.redis})`;

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[#D8D0C0] bg-[#FFFCF6] px-3 py-1 text-xs font-medium text-[#252925]">
      <span aria-hidden className={`inline-block size-2 rounded-full ${color}`} />
      <span>{label}</span>
    </div>
  );
}
