import inventory from "./inventory.json";
import catalogue from "./catalogue.json";
import type { components } from "../api/schema";
type V = components["schemas"]["VehicleInput"];
export const key = "evc.sandbox",
  minute = 60000,
  day = 1440 * minute,
  timeout = Math.max(1, Number(process.env.NEXT_PUBLIC_IDLE) || 30) * minute;
export type Role = "car" | "scooter" | "pune" | "lonavala" | "planner" | "guest";
export const driver = (r: Role) => r === "guest" || r === "car" || r === "scooter";
export const iso = (t: number) => new Date(t).toISOString();
export const midnight = (now: number) =>
  Math.floor((now + 330 * minute) / day) * day - 330 * minute;
export const distance = (a: number, b: number, c: number, d: number) =>
  Math.hypot((a - c) * 111, (b - d) * 105);
export function bays() {
  return inventory.map((s, i) => ({
    ...s,
    id: i + 1,
    chargers: s.chargers.map((c, j) => ({
      ...c,
      id: (i + 1) * 100 + j + 1,
      station_id: i + 1,
      status: (i > 4 && j === 0 && i % 7 === 0
        ? "offline"
        : i > 4 && j === 1 && i % 5 === 0
          ? "faulty"
          : "available") as string,
      supported_brands: c.connector === "LECCS" ? ["Ather", "Hero VIDA"] : ([] as string[]),
      supported_models: [] as string[],
      access_notes: "",
    })),
  }));
}
export type Station = ReturnType<typeof bays>[number];
export type Bay = Station["chargers"][number];
export type Booking = {
  id: number;
  owner: string;
  bay: number;
  start: number;
  end: number;
  status: string;
  kwh: number;
  initial: number;
  target: number;
  price: number;
  created: number;
  started?: number;
  finished?: number;
  cleared?: boolean;
  walk?: boolean;
  delivered?: number;
  vehicle?: V;
  minutes?: number;
  arrival?: object;
  interrupted?: boolean;
};
export type Miss = { station: number; at: number; reason: string; connector: string };
export type State = {
  role: Role;
  last: number;
  lastTick?: number;
  stations: Station[];
  vehicles: Partial<Record<Role, V>>;
  guest?: { name: string; email?: string; username?: string };
  bookings: Booking[];
  queue: {
    id: number;
    station: number;
    connector: string;
    energy_kwh?: number | null;
    duration_minutes?: number | null;
    current_soc?: number | null;
    target_soc?: number | null;
    arrived_at: string;
  }[];
  misses: Miss[];
  log: { at: number; bay: number; event: string }[];
  nearby: Record<number, unknown[]>;
  scenarios: { name: string; reduction: number }[];
};
export function vehicle(id: string) {
  const v = catalogue.vehicles.find((x) => x.id === id)!;
  return {
    ...v,
    catalogue_id: v.id,
    full_range_km: v.vehicle_class === "2W" ? 100 : 340,
    max_dc_kw: v.vehicle_class === "2W" ? 3 : 45,
    battery_health_pct: 100,
    model_year: 2025,
  } as V;
}
export function baseline(now = Date.now()): State {
  const stations = bays(),
    bookings: Booking[] = [],
    queue: State["queue"] = [],
    misses: Miss[] = [],
    log: State["log"] = [];
  const start = midnight(now);
  for (const s of stations) {
    const focus = ["Pune", "Lonavala"].includes(s.short_name);
    if (focus) {
      const extra = { ...s.chargers[0], id: s.id * 100 + 90, code: "EV90" };
      s.chargers.push(
        extra,
        { ...extra, id: extra.id + 1, code: "EV91", status: "faulty" },
        { ...extra, id: extra.id + 2, code: "EV92", status: "offline" },
        {
          ...extra,
          id: extra.id + 3,
          code: "EV93",
          connector: "LECCS",
          power_kw: 3,
          price_per_kwh: 14,
          supported_brands: ["Ather", "Hero VIDA"],
        },
      );
      queue.push({
        id: s.id,
        station: s.id,
        connector: "CCS2",
        energy_kwh: 14,
        arrived_at: iso(now - 6 * minute),
      });
      log.push(
        { at: now - day * 2, bay: extra.id, event: "Connector inspected and repaired" },
        { at: now - minute * 55, bay: extra.id + 1, event: "Fault reported" },
      );
    }
    for (let d = -13; d <= 0; d++) {
      const count = ((s.id * 13 + 17 * d + 400) % 4) + (focus ? 3 : 0);
      for (let i = 0; i < count; i++)
        misses.push({
          station: s.id,
          at: Math.min(now, start + d * day + (i % 2 ? 18 : 8 + i) * 60 * minute),
          connector: i === 1 ? "LECCS" : "CCS2",
          reason: ["all_full", "none_compatible", "charger_faulty", "distance", "capacity"][
            (s.id + i + d + 15) % 5
          ],
        });
    }
    for (const [j, c] of s.chargers.entries()) {
      if (c.status !== "available") continue;
      const add = (t: number, duration: number, status: string, owner = "visitor") => {
        const minutes = duration - 5,
          kwh = Math.min((c.power_kw * minutes) / 66, c.connector === "LECCS" ? 2.8 : 32);
        bookings.push({
          id: bookings.length + 1,
          owner,
          bay: c.id,
          start: t,
          end: t + duration * minute,
          status,
          kwh,
          price: c.price_per_kwh,
          created: t - 30 * minute,
          initial: 25,
          target: 80,
          minutes,
          started: status === "completed" ? t : undefined,
          finished: status === "completed" ? t + minutes * minute : undefined,
          cleared: status === "completed",
          delivered: status === "completed" ? kwh : undefined,
        });
      };
      if (focus || j === 0) {
        for (let d = focus ? -13 : -1; d <= 0; d++) {
          for (let h = 7 + ((j + s.id + d + 14) % 3); h <= 22; h += 3 + ((s.id + j + d + 14) % 3)) {
            const t = start + d * day + h * 60 * minute;
            if (t + 60 * minute < now - 45 * minute)
              add(
                t,
                30 + 15 * ((h + j) % 3),
                "completed",
                d === -1 && h < 10 && s.id === 1 && [0, 7].includes(j)
                  ? j === 0
                    ? "car"
                    : "scooter"
                  : "visitor",
              );
            else if (t > now + 130 * minute) add(t, 45, "booked");
          }
        }
      }
      if (focus && j === 0) {
        const failed = bookings.find((r) => r.bay === c.id && r.finished && r.owner === "visitor");
        if (failed) {
          failed.interrupted = true;
          failed.delivered = 0;
          log.push(
            { at: failed.start, bay: c.id, event: "Fault reported" },
            { at: failed.end, bay: c.id, event: "Repair completed" },
          );
        }
      }
      if (
        c.code === "EV90" ||
        (!focus && j === 1 && s.id % 4 === 0 && s.short_name !== "Kamshet")
      ) {
        add(now - 10 * minute, 45, "checked_in");
        bookings.at(-1)!.started = now - 5 * minute;
      } else if (j === 1 && focus) add(now + 10 * minute, 45, "booked");
      else if (!focus && j === 0 && s.id % 6 === 0) {
        add(now - 35 * minute, 30, "completed");
        bookings.at(-1)!.cleared = false;
      }
    }
  }
  return {
    role: "car",
    last: now,
    stations,
    bookings,
    queue,
    misses,
    log,
    vehicles: { car: vehicle("tata-nexon-45"), scooter: vehicle("ather-450x-35-current") },
    nearby: {},
    scenarios: [],
  };
}
let cache: State | undefined;
export function read() {
  if (!sessionStorage.getItem(key)) {
    cache = undefined;
    return;
  }
  const s: State = cache ?? JSON.parse(sessionStorage.getItem(key)!);
  if (Date.now() - s.last >= timeout) {
    clear();
    return;
  }
  cache = s;
  return s;
}
export function clear() {
  cache = undefined;
  sessionStorage.removeItem(key);
}
export function save(s: State, notify = true) {
  sessionStorage.setItem(key, JSON.stringify(s));
  cache = s;
  if (notify) window.dispatchEvent(new Event("sandbox-change"));
}
export function choose(role: Role) {
  const s = read() ?? baseline();
  s.role = role;
  s.last = Date.now();
  save(s, false);
  return "/sandbox/" + (driver(role) ? "owner" : role === "planner" ? "planner" : "operator");
}
export function temporary(name: string, username?: string, email?: string) {
  const s = read() ?? baseline();
  s.guest = { name, username, email };
  s.role = "guest";
  s.last = Date.now();
  save(s, false);
}
export const stationFor = (s: State) =>
  s.stations.find((x) => x.short_name.toLowerCase() === s.role)!;
export function progress(r: Booking, now: number) {
  const fraction = r.finished
    ? 1
    : r.started
      ? Math.min(
          1,
          ((now - r.started) * (r.owner === "visitor" ? 1 : 60)) / ((r.minutes || 30) * minute),
        )
      : 0;
  return {
    energy: r.delivered ?? r.kwh * fraction,
    percent: Math.round(r.initial + (r.target - r.initial) * fraction),
    fraction,
  };
}
export function finish(r: Booking, now: number) {
  r.delivered = progress(r, now).energy;
  r.status = "completed";
  r.finished = now;
}
export function tick(s: State, now: number) {
  let changed = false;
  for (const r of s.bookings) {
    if (r.status === "checked_in" && progress(r, now).fraction >= 1) {
      finish(r, now);
      changed = true;
    }
    if (r.status === "booked" && now > r.start + 10 * minute) {
      r.status = "expired";
      changed = true;
    }
    if (r.owner === "visitor" && r.finished && !r.cleared && now > r.end + 10 * minute) {
      r.cleared = true;
      changed = true;
    }
  }
  return changed;
}
export function status(s: State, c: Bay, now: number) {
  if (c.status !== "available") return c.status;
  const current = s.bookings.find(
    (r) => r.bay === c.id && !r.cleared && (r.status === "checked_in" || r.status === "completed"),
  );
  if (current) return current.finished ? "occupied" : "charging";
  return s.bookings.some(
    (r) => r.bay === c.id && r.status === "booked" && r.start <= now + 15 * minute,
  )
    ? "reserved"
    : "available";
}
export function fits(s: State, c: Bay, start: number, end: number, skip?: number) {
  return (
    c.status === "available" &&
    !s.bookings.some(
      (r) =>
        r.id !== skip &&
        r.bay === c.id &&
        !r.cleared &&
        ((["booked", "checked_in"].includes(r.status) && start < r.end && end > r.start) ||
          (r.status === "completed" && start < Date.now() + 5 * minute)),
    )
  );
}
