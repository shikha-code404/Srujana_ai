"use client";

import { useState } from "react";
import { useAsync } from "@/hooks/useAsync";
import { useInterval } from "@/hooks/useInterval";
import { api, unwrap } from "@/lib/api";

/** Booking limits, plus the current time on the server's clock (which a demo may shift). */
export function useRules() {
  const request = useAsync("rules", async () => {
    const rules = await unwrap(api.GET("/api/v1/rules"));
    return { rules, offset: Date.parse(rules.now) - Date.now() };
  });
  const [tick, setTick] = useState(() => Date.now());
  useInterval(() => setTick(Date.now()), 15_000);
  const rules = request.data?.rules;
  const now = request.data ? Math.max(tick + request.data.offset, Date.parse(rules!.now)) : 0;
  return { rules, now, error: request.error, loading: request.loading, reload: request.reload };
}
