"use client";

import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";

export default function BackendStatus() {
  const { data, error, loading } = useAsync("health", () => unwrap(api.GET("/api/v1/health")));
  const ok = data?.status === "ok";
  const color = loading ? "bg-gray-400" : ok ? "bg-mint-deep" : "bg-danger";
  const label = loading
    ? "Checking backend…"
    : error
      ? "Backend unreachable"
      : ok
        ? "Backend healthy"
        : `Backend degraded (db: ${data?.db}, redis: ${data?.redis})`;

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block h-3 w-3 rounded-full ${color}`} />
      <span>{label}</span>
    </div>
  );
}
