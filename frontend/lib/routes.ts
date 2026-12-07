import { appPath, isMobileBuild } from "@/lib/target";

/**
 * Link to a station's detail page. The web keeps /owner/stations/{id}; the static mobile
 * export cannot pre-render every station id, so it uses /owner/station/?id={id}.
 */
export function stationHref(id: number, query?: string | URLSearchParams): string {
  const extra = query ? query.toString() : "";
  if (!isMobileBuild) return `/owner/stations/${id}${extra ? `?${extra}` : ""}`;
  return appPath(`/owner/station?id=${id}${extra ? `&${extra}` : ""}`);
}

export const isStationPath = (pathname: string) =>
  pathname.startsWith("/owner/stations/") || pathname.startsWith("/owner/station/");
