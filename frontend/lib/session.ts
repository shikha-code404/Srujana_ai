import type { Role } from "@/lib/api";

export const TOKEN_COOKIE = "evc_token";

export const backendUrl = () => process.env.BACKEND_URL || "http://localhost:8000";

export function homeFor(role: Role): string {
  if (role === "driver") return "/owner";
  if (role === "operator") return "/operator";
  return "/planner"; // planners and admins
}

/**
 * Reads the role for routing only. The signature is not checked here; the backend
 * verifies the token on every request and is the actual authority.
 */
export function readToken(token: string | undefined): { role: Role; exp: number } | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) return null;
    return { role: payload.role, exp: payload.exp };
  } catch {
    return null;
  }
}

/** Blocks cross-site form posts: a browser always sends Origin on those. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}
