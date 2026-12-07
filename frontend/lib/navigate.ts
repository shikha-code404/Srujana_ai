import { isMobileBuild } from "@/lib/target";

/**
 * Leaves the current screen for `path`, dropping client state.
 *
 * Web: a full page load, as before. Mobile: Capacitor's local server answers every
 * extension-less path with the root index.html, so a full load of /owner/bookings/ would
 * show the wrong page; the app navigates with the Next.js router instead (it fetches the
 * route's .txt payload, which resolves). MobileRuntime registers the router.
 */
type Navigate = (path: string) => void;
let routerReplace: Navigate | null = null;

export function registerNavigator(navigate: Navigate | null): void {
  routerReplace = navigate;
}

export function go(path: string): void {
  if (isMobileBuild && routerReplace) routerReplace(path);
  else window.location.assign(path);
}
