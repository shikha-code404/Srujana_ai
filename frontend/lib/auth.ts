import { homeFor, readToken } from "@/lib/session";
import type { components } from "@/lib/api/schema";
import { apiOrigin, appPath, isMobileBuild } from "@/lib/target";
import { clearToken, setToken } from "@/lib/token";

/**
 * Login, registration and logout for both builds.
 * Web: the Next.js route handlers set and clear the httpOnly cookie; the token never
 * reaches browser code. Mobile: FastAPI is called directly and the token goes to the
 * device's secure storage.
 */
export class AuthError extends Error {}

type AuthResult = { home: string };

function detail(body: unknown, fallback: string): string {
  const value = (body as { detail?: unknown } | null)?.detail;
  return typeof value === "string" ? value : fallback;
}

async function post(url: string, body: unknown, fallback: string): Promise<unknown> {
  let response: Response;
  const controller = isMobileBuild ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), 60000) : undefined;
  let data: unknown;
  try {
    response = await fetch(url, {
      signal: controller?.signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    data = await response.json().catch(() => ({}));
    if (controller?.signal.aborted) throw new Error();
  } catch {
    if (controller?.signal.aborted) {
      throw new AuthError("The server took too long to respond. Please try again.");
    }
    throw new AuthError("Cannot reach the server. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new AuthError(detail(data, fallback));
  return data;
}

async function signedIn(data: unknown): Promise<AuthResult> {
  const token = (data as { access_token?: string }).access_token;
  const session = readToken(token);
  if (!token || !session) throw new AuthError("The server returned an invalid session");
  await setToken(token);
  return { home: appPath(homeFor(session.role)) };
}

export function loginIdentity(value: string) {
  const id = value.trim();
  return id.includes("@") ? { email: id } : { username: id };
}

export async function login(identifier: string, password: string): Promise<AuthResult> {
  const body = { ...loginIdentity(identifier), password };
  const fallback = "Could not log in";
  if (!isMobileBuild) return (await post("/api/auth/login", body, fallback)) as AuthResult;
  return signedIn(await post(`${apiOrigin}/api/v1/auth/login`, body, fallback));
}

/** `fallback` is shown when the server's error has no plain-text detail. */
export async function register(
  body: components["schemas"]["RegisterRequest"],
  fallback: string,
): Promise<AuthResult> {
  if (new URLSearchParams(location.search).get("sandbox") === "1") {
    if (process.env.NEXT_PUBLIC_SANDBOX !== "true" || isMobileBuild)
      throw new AuthError("Temporary registration is unavailable.");
    const { temporary } = await import("./sandbox/state");
    temporary(body.name, body.username || undefined, body.email || undefined);
    return { home: "/sandbox/owner/profile" };
  }
  if (!isMobileBuild) return (await post("/api/auth/register", body, fallback)) as AuthResult;
  return signedIn(await post(`${apiOrigin}/api/v1/auth/register`, body, fallback));
}

export async function logout(): Promise<void> {
  if (location.pathname.startsWith("/sandbox")) {
    sessionStorage.removeItem("evc.sandbox");
    return;
  }
  if (isMobileBuild) await clearToken();
  else await fetch("/api/auth/logout", { method: "POST" });
}
