// The pilot is in Pune, so every time is shown in IST whatever the device is set to.
const zone = "Asia/Kolkata";
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: zone,
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: zone,
  weekday: "short",
  day: "numeric",
  month: "short",
});

export const formatTime = (value: string | number | Date) => timeFormat.format(new Date(value));
export const formatDay = (value: string | number | Date) => dayFormat.format(new Date(value));
export const formatRange = (start: string, end: string) =>
  `${formatTime(start)} – ${formatTime(end)}`;
export const formatRupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const words = (value: string) => value.replace(/_/g, " ");

// Round display values only. Preserve precision for routing, billing and map pins.
export const measurement = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? "—" : value.toFixed(2);
export const quantity = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? "—" : String(Number(value.toFixed(2)));
