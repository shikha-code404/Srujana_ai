"use client";

import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";

export function useUser() {
  return useAsync("auth-me", () => unwrap(api.GET("/api/v1/auth/me")));
}

export function getInitials(name: string | undefined): string {
  if (!name) return "EV";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function roleLabel(role: string | undefined): string {
  if (role === "driver") return "EV Owner";
  if (role === "operator") return "Station Operator";
  if (role === "planner") return "Infrastructure Planner";
  if (role === "admin") return "Administrator";
  return "Pilot Member";
}
