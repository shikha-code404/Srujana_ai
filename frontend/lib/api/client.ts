import createClient from "openapi-fetch";
import type { paths } from "./schema";

// All calls go through the Next.js server, which adds the token from the httpOnly cookie.
export const api = createClient<paths>({ baseUrl: "/api/backend" });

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
    // A full page load on purpose: the session is gone, so drop all client state.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  if (!response.ok || data === undefined) {
    throw new ApiError(describe(error, response.status), response.status);
  }
  return data;
}
