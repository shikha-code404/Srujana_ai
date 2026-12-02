"use client";

import { useEffect, useState } from "react";
import { getHealth, type HealthResponse } from "@/lib/api";

export default function BackendStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setFailed(true));
  }, []);

  const loading = !health && !failed;
  const ok = health?.status === "ok";
  const color = loading ? "bg-gray-400" : ok ? "bg-green-500" : "bg-red-500";
  const label = loading
    ? "Checking backend…"
    : failed
      ? "Backend unreachable"
      : ok
        ? "Backend healthy"
        : `Backend degraded (db: ${health?.db}, redis: ${health?.redis})`;

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block h-3 w-3 rounded-full ${color}`} />
      <span>{label}</span>
    </div>
  );
}
