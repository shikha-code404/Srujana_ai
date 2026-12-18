import createClient from "openapi-fetch";
import { go } from "@/lib/navigate";
import { apiOrigin, appPath, isMobileBuild } from "@/lib/target";
import { clearToken, getToken } from "@/lib/token";
import type { paths } from "./schema";

// Web: calls go through the Next.js server, which adds the token from the httpOnly cookie.
// Mobile: calls go straight to FastAPI with the token from the device's secure storage.
export const api = createClient<paths>({
  fetch: async (request) => {
    if (typeof window !== "undefined" && /^\/sandbox(?:\/|$)/.test(location.pathname)) {
      const { handle } = await import("@/lib/sandbox/api");
      return handle(request);
    }
    return fetch(request);
  },
  baseUrl: isMobileBuild ? apiOrigin : "/api/backend",
});

if (isMobileBuild) {
  api.use({
    async onRequest({ request }) {
      const token = await getToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function describe(error: unknown, status: number): string {
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d: { msg?: string }) => d.msg).join("; ");
  return `Request failed (${status})`;
}

/** Returns the response body, or throws an ApiError with a message fit to show. */
export async function unwrap<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result;
  try {
    result = await request;
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection.", 0);
  }
  const { data, error, response } = result;
  if (response.status === 401 && typeof window !== "undefined") {
    // The session is gone (the web proxy already dropped the cookie; the app drops its
    // stored token), so leave for login without keeping any client state.
    if (isMobileBuild) await clearToken();
    go(appPath(`/login?next=${encodeURIComponent(window.location.pathname)}`));
  }
  if (!response.ok || data === undefined) {
    throw new ApiError(describe(error, response.status), response.status);
  }
  return data;
}
