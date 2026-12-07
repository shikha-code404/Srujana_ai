/**
 * Which build this is. The web build keeps the cookie session, the /api/backend proxy and
 * proxy.ts; the mobile build is a static export bundled into the Capacitor app.
 */
export const isMobileBuild = process.env.NEXT_PUBLIC_BUILD_TARGET === "mobile";

/** The backend origin the mobile app calls directly, e.g. https://evconnect-api.onrender.com. */
export const apiOrigin = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** Static export pages need a trailing slash so the bundled files resolve. */
export function appPath(path: string): string {
  if (!isMobileBuild) return path;
  const [pathname, query] = path.split("?");
  const withSlash = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return query ? `${withSlash}?${query}` : withSlash;
}
