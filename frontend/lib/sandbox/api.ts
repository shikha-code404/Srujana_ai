import {
  read,
  save,
  driver,
  stationFor,
  iso,
  status,
  tick,
  minute,
  distance,
  day,
  fits,
  progress,
  type Booking,
  type State,
  type Bay,
  type Station,
} from "./state";
import { dashboard, registrations, recommendations } from "./metrics";
import catalogue from "./catalogue.json";
import type { components } from "../api/schema";
type Schema = components["schemas"];
type Form = Schema["ReservationCreate"] &
  Schema["ChargerCreate"] &
  Schema["ArrivalCreate"] &
  Schema["TripInput"] &
  Schema["Comparison"] & { work: string; query: string; places: unknown[]; qr_token: string };
const round = (n: number) => Math.round(n * 100) / 100;
function fail(msg: string): never {
  throw new Error(msg);
}
export function receipt(r: Booking) {
  const total = round((r.delivered ?? 0) * r.price);
  return {
    total,
    energy_kwh: round(r.delivered ?? 0),
    deposit_applied: Math.min(total, 75),
    deposit_returned: round(Math.max(0, 75 - total)),
    balance_due: round(Math.max(0, total - 75)),
  };
}
function reservation(s: State, r: Booking) {
  const st = s.stations[Math.floor(r.bay / 100) - 1],
    c = st.chargers.find((c) => c.id === r.bay)!;
  return {
    ...r,
    station_id: st.id,
    station_name: st.name,
    charger_id: c.id,
    charger_code: c.code,
    slot_start: iso(r.start),
    slot_end: iso(r.end),
    created_at: iso(r.created),
    deposit_amount: 75,
    deposit_status:
      r.status === "expired"
        ? "kept"
        : r.status === "cancelled"
          ? "refunded"
          : r.finished
            ? "applied"
            : "held",
    qr_token: "sandbox-" + r.id,
    bay_occupied: !!r.started && !r.cleared,
    charging_completed_at: r.finished ? iso(r.finished) : null,
    vehicle_snapshot: r.vehicle ?? null,
    bill: r.finished ? receipt(r) : null,
    charging_plan: {
      reserved_minutes: (r.end - r.start) / minute,
      energy_kwh: round(r.kwh),
      price_per_kwh: r.price,
      estimated_cost: round(r.kwh * r.price),
      charging_minutes: r.minutes,
      buffer_minutes: 5,
      current_soc: r.initial,
      target_soc: r.target,
    },
  };
}
export function begin(s: State, r: Booking, now: number) {
  if (r.status !== "booked" || s.bookings.some((t) => t.bay === r.bay && t.started && !t.cleared))
    fail("The bay is still occupied.");
  const c = s.stations.flatMap((st) => st.chargers).find((c) => c.id === r.bay)!;
  if (c.status !== "available" || !fits(s, c, now, now + (r.minutes || 30) * 1000, r.id))
    fail("This charger is unavailable.");
  r.status = "checked_in";
  r.started = now;
}
function book(s: State, b: Form, path: string, now: number) {
  const st = s.stations[b.station_id - 1],
    v = s.vehicles[s.role];
  if (!v) fail("Save your vehicle first.");
  const start = Date.parse(b.slot_start);
  if (!Number.isFinite(start) || start < now || start > now + 121 * minute || start % (15 * minute))
    fail("Select an upcoming quarter hour.");
  const compatible = (c: Bay) =>
    c.connector === b.connector &&
    v.connectors.includes(c.connector as Schema["Connector"]) &&
    (!c.supported_brands?.length || c.supported_brands.includes(v.brand ?? "")) &&
    (!c.supported_models?.length || c.supported_models.includes(v.model ?? ""));
  const quotes = (station: Station) =>
    station.chargers.filter(compatible).map((c) => {
      const capacity = ((v.battery_kwh || 0) * (v.battery_health_pct ?? 100)) / 100;
      const power = Math.min(
        c.power_kw,
        (c.charger_type === "AC" ? v.max_ac_kw : v.max_dc_kw) ?? 0,
      );
      if (!b.duration_minutes && (!power || !capacity))
        fail("Confirm battery capacity and charging input limit in My vehicle.");
      const initial = b.current_soc ?? 20;
      const energy =
        b.energy_kwh ??
        (b.target_soc != null
          ? (capacity * (b.target_soc - initial)) / 100
          : Math.min(
              capacity * 0.8 || Infinity,
              ((power || c.power_kw) * (b.duration_minutes! - 5)) / 66,
            ));
      if (!(energy > 0) || (energy > capacity + 0.01 && capacity > 0))
        fail("Check your battery and energy target.");
      const minutes = b.duration_minutes
        ? b.duration_minutes - 5
        : Math.ceil((66 * energy) / power);
      const duration = b.duration_minutes || 15 * Math.ceil((minutes + 5) / 15);
      const end = start + duration * minute;
      const available = fits(s, c, start, end);
      return {
        charger_id: c.id,
        charger_code: c.code,
        available,
        slot_start: iso(start),
        slot_end: iso(end),
        deposit_amount: available ? 75 : null,
        plan: {
          energy_kwh: round(energy),
          effective_power_kw: power,
          current_soc: initial,
          target_soc:
            b.target_soc ??
            Math.min(100, initial + Math.round((100 * energy) / (capacity || energy))),
          charging_minutes: minutes,
          reserved_minutes: duration,
          buffer_minutes: 5,
          price_per_kwh: c.price_per_kwh,
          estimated_cost: round(energy * c.price_per_kwh),
          assumptions: "Includes a 10% time allowance and five minutes to unplug.",
        },
      };
    });
  const options = quotes(st);
  if (path.endsWith("/quote")) return options;
  const q = options.find((q) => q.available && (!b.charger_id || q.charger_id === b.charger_id));
  if (!q) {
    const reason = !options.length
      ? "none_compatible"
      : st.chargers.filter(compatible).every((c) => c.status !== "available")
        ? "charger_faulty"
        : "all_full";
    s.misses.push({ at: now, station: st.id, connector: b.connector, reason });
    const km = (a: Station) => distance(st.lat, st.lng, a.lat, a.lng);
    for (const a of s.stations.filter((a) => a !== st).sort((a, b) => km(a) - km(b))) {
      const alt = quotes(a).find((x) => x.available);
      if (alt)
        return {
          unmet: true,
          reason,
          unmet_request_id: s.misses.length,
          alternative: {
            station_id: a.id,
            station_name: a.name,
            charger_id: alt.charger_id,
            charger_code: alt.charger_code,
            power_kw: a.chargers.find((c) => c.id === alt.charger_id)!.power_kw,
            distance_km: round(km(a)),
          },
        };
    }
    return { unmet: true, reason, unmet_request_id: s.misses.length };
  }
  if (path.endsWith("alternatives")) return { unmet: false };
  const end = Date.parse(q.slot_end);
  if (
    s.bookings.some(
      (r) =>
        r.owner === s.role &&
        ["booked", "checked_in"].includes(r.status) &&
        start < r.end &&
        end > r.start,
    )
  )
    fail("You already have a reservation in this window.");
  const r: Booking = {
    id: s.bookings.length + 1,
    bay: q.charger_id,
    owner: s.role,
    start,
    end,
    created: now,
    price: q.plan.price_per_kwh,
    kwh: q.plan.energy_kwh,
    minutes: q.plan.charging_minutes,
    initial: q.plan.current_soc,
    target: q.plan.target_soc,
    status: "booked",
    vehicle: v,
  };
  s.bookings.push(r);
  return { unmet: false, reservation: reservation(s, r) };
}
function operator(s: State, p: string[], b: Form, now: number) {
  const st = stationFor(s),
    id = Number(p[3]),
    action = p.at(-1);
  if (p[2] === "stations" && !id) return [{ ...st, charger_count: st.chargers.length }];
  if (p[2] === "chargers") {
    const c = st.chargers.find((c) => c.id === id)!;
    if (!c) fail("Wrong station");
    if (action === "support") {
      Object.assign(c, {
        supported_brands: b.supported_brands,
        supported_models: b.supported_models,
        access_notes: b.access_notes,
      });
      return c;
    }
    if (action === "release-bay") {
      s.bookings.filter((r) => r.bay === id && r.finished).forEach((r) => (r.cleared = true));
      return c;
    }
    if (action === "maintenance") {
      s.log.push({ bay: id, event: b.work, at: now });
      return {};
    }
    if (!["fault", "repair"].includes(action!)) fail("Unknown command");
    c.status = action === "fault" ? "faulty" : "available";
    s.log.push({
      bay: id,
      event: action === "fault" ? "Fault reported" : "Repair completed",
      at: now,
    });
    const moved: number[] = [],
      cancelled: number[] = [];
    if (action === "fault") {
      for (const ongoing of s.bookings.filter((r) => r.bay === id && r.status === "checked_in")) {
        ongoing.delivered = progress(ongoing, now).energy;
        ongoing.finished = now;
        ongoing.status = "completed";
        ongoing.interrupted = true;
      }
    }
    if (action === "fault")
      for (const r of s.bookings.filter((r) => r.bay === id && r.status === "booked")) {
        const alt = st.chargers.find(
          (t) =>
            t.connector === c.connector && t.power_kw >= c.power_kw && fits(s, t, r.start, r.end),
        );
        if (alt) {
          r.bay = alt.id;
          moved.push(r.id);
        } else {
          r.status = "cancelled";
          cancelled.push(r.id);
          s.misses.push({
            station: st.id,
            at: now,
            reason: "charger_faulty",
            connector: c.connector,
          });
        }
      }
    return {
      charger_id: id,
      status: c.status,
      moved_reservation_ids: moved,
      cancelled_reservation_ids: cancelled,
    };
  }
  if (st.id !== id) fail("Wrong station");
  if (action === "dashboard") return dashboard(s, st, now);
  if (action === "bay-codes")
    return st.chargers.map((c) => ({
      charger_id: c.id,
      charger_code: c.code,
      connector: c.connector,
      qr_text: "sandbox-bay-" + c.id,
    }));
  if (action === "nearby") {
    s.nearby[id] = b.places;
    return b;
  }
  if (action === "chargers") {
    if (st.chargers.some((c) => c.code === b.code) || st.chargers.length >= 95)
      fail("Choose another bay code.");
    const c = {
      ...b,
      price_per_kwh: Number(b.price_per_kwh),
      id: Math.max(...st.chargers.map((c) => c.id)) + 1,
      station_id: id,
      status: "available",
      supported_brands: b.supported_brands ?? [],
      supported_models: b.supported_models ?? [],
      access_notes: b.access_notes ?? "",
    };
    st.chargers.push(c);
    return c;
  }
  if (action === "reliability")
    return st.chargers.map((c) => {
      const events = s.log.filter((l) => l.bay === c.id);
      const faults = events.filter((l) => l.event === "Fault reported").length;
      const sessions = s.bookings.filter((r) => r.bay === c.id && r.finished);
      const hours = 14 * 24;
      const lastService =
        events.filter((e) => !["Fault reported", "Repair completed"].includes(e.event)).at(-1)
          ?.at ?? 0;
      const recentFaults = events.filter(
        (e) => e.at > lastService && e.event === "Fault reported",
      ).length;
      const down = events.reduce(
        (t, l, i) =>
          l.event === "Fault reported"
            ? t +
              ((events.slice(i + 1).find((x) => x.event === "Repair completed")?.at ?? now) -
                l.at) /
                3600000
            : t,
        0,
      );
      return {
        id: c.id,
        code: c.code,
        uptime: c.status === "offline" ? 0 : round(100 * (1 - Math.min(hours, down) / hours)),
        observed_hours: hours,
        faults,
        failures: { interrupted: sessions.filter((r) => r.interrupted || !r.delivered).length },
        sessions: sessions.length,
        history: events.reverse().map((e) => ({ at: iso(e.at), work: e.event })),
        alert:
          c.status !== "available"
            ? "Inspect connection and test before returning to service."
            : recentFaults > 1
              ? "Schedule connector inspection."
              : null,
      };
    });
  const model = catalogue.vehicles.find((v) => v.id === b.vehicle_id);
  if (action === "walk-in-arrivals") {
    const a = {
      ...b,
      vehicle_model: model?.model,
      id: now,
      station: id,
      arrived_at: iso(now),
      energy_kwh:
        b.energy_kwh ??
        (b.target_soc
          ? round(((model?.battery_kwh ?? 0) * (b.target_soc - b.current_soc!)) / 100)
          : null),
    };
    s.queue.push(a);
    return a;
  }
  const queued = s.queue.filter((q) => q.station === id);
  const a =
    action === "walk-ins"
      ? { ...b, id: now, arrived_at: iso(now) }
      : queued.find((q) => q.id === Number(p[5]));
  if (!a) fail("Arrival is no longer waiting.");
  if (action === "dismiss") {
    s.queue = s.queue.filter((q) => q.id !== a.id);
    return a;
  }
  const attempt = (entry: typeof a, c: Bay) => {
    const edition = catalogue.vehicles.find(
      (v) => v.id === ("vehicle_id" in entry ? entry.vehicle_id : undefined),
    );
    if (
      edition &&
      (!edition.connectors.some((x) => x === c.connector) ||
        (c.supported_brands?.length && !c.supported_brands.includes(edition.brand)))
    )
      return { minutes: 0, end: now, ok: false };
    const minutes =
      entry.duration_minutes ?? Math.ceil((66 * (entry.energy_kwh ?? 0)) / c.power_kw);
    const end = now + minutes * minute;
    return {
      minutes,
      end,
      ok:
        minutes > 0 &&
        entry.connector === c.connector &&
        status(s, c, now) === "available" &&
        fits(s, c, now, end + 5 * minute),
    };
  };
  for (const c of st.chargers) {
    const { minutes, end, ok } = attempt(a, c);
    if (
      !ok ||
      queued.some((q) => q.id !== a.id && q.arrived_at <= a.arrived_at && attempt(q, c).ok)
    )
      continue;
    const r: Booking = {
      id: s.bookings.length + 1,
      created: Date.parse(a.arrived_at),
      bay: c.id,
      start: now,
      end: end + 5 * minute,
      minutes,
      owner: "walk-in",
      walk: true,
      status: "checked_in",
      started: now,
      price: c.price_per_kwh,
      kwh: a.energy_kwh ?? round((c.power_kw * minutes) / 66),
      initial: a.current_soc ?? 20,
      target: a.target_soc ?? 80,
      arrival: a,
    };
    s.bookings.push(r);
    s.queue = s.queue.filter((q) => q.id !== a.id);
    return {
      accepted: true,
      session_id: r.id,
      charger_id: c.id,
      charger_code: c.code,
      predicted_minutes: minutes,
      predicted_end: iso(end),
      rejected: [],
    };
  }
  return {
    accepted: false,
    rejected: st.chargers.map((c) => ({
      charger_id: c.id,
      charger_code: c.code,
      reason: "No compatible gap with five minutes for turnover, or another driver has priority.",
    })),
  };
}
function study(s: State, b: Form, now: number) {
  const misses = s.misses.filter((m) => m.at >= now - 7 * day).sort((a, b) => a.at - b.at);
  const impact = (proposal: Schema["Proposal"] & { power?: number }) => {
    let nearby = 0,
      compatible = 0,
      served = 0;
    const occupied = Array<number>(proposal.bays).fill(0);
    for (const m of misses) {
      const st = s.stations[m.station - 1];
      if (distance(proposal.lat, proposal.lng, st.lat, st.lng) > 5) continue;
      nearby++;
      if (m.connector !== proposal.connector) continue;
      compatible++;
      const idx = occupied.findIndex((t) => t <= m.at);
      if (idx < 0) continue;
      const kwh = m.connector === "LECCS" ? 2 : 20;
      occupied[idx] = m.at + minute * (5 + Math.ceil((66 * kwh) / (proposal.power || 60)));
      served++;
    }
    return { nearby, compatible, served, remaining: misses.length - served };
  };
  return {
    total: misses.length,
    first: impact(b.first),
    second: impact(b.second),
    areas: s.stations
      .map((st) => {
        const group = misses.filter((m) => m.station === st.id);
        const tally = (a: string[]) =>
          Object.fromEntries(
            Array.from(new Set(a)).map((k) => [k, a.filter((v) => v === k).length]),
          );
        return {
          station: st.name,
          lat: st.lat,
          lng: st.lng,
          requests: group.length,
          reasons: tally(group.map((m) => m.reason)),
          connectors: tally(group.map((m) => m.connector)),
          nearby: tally(st.chargers.map((c) => c.connector)),
          too_far: group.filter((m) => m.reason === "distance").length,
        };
      })
      .filter((a) => a.requests)
      .sort((a, b) => b.requests - a.requests),
  };
}
function trip(s: State, b: Form, now: number) {
  const km =
    b.permitted_road_distance_km ||
    distance(b.origin_lat, b.origin_lng, b.destination_lat, b.destination_lng) * 1.25;
  const range = b.full_range_km || s.vehicles[s.role]?.full_range_km || 200;
  const reachable = Math.max(0, (range * (b.battery_percent - 15)) / 100);
  const speed = b.average_speed_kmh || (b.mode === "pune" ? 35 : 60);
  const minutes = Math.ceil((60 * km) / speed);
  const at = Date.parse(b.depart_at || "") || now;
  const v = s.vehicles[s.role];
  const options = s.stations.flatMap((st) =>
    st.chargers
      .filter(
        (c) =>
          c.status === "available" &&
          v?.connectors.includes(c.connector as Schema["Connector"]) &&
          (!c.supported_brands?.length || c.supported_brands.includes(v.brand ?? "")) &&
          (!c.supported_models?.length || c.supported_models.includes(v.model ?? "")),
      )
      .map((c) => ({
        name: st.name,
        station_id: st.id,
        charger_id: c.id,
        lat: st.lat,
        lng: st.lng,
        distance_km: distance(st.lat, st.lng, b.destination_lat, b.destination_lng),
        connector: c.connector,
        power_kw: c.power_kw,
        arrival_at: iso(at + minutes * minute),
        availability: status(s, c, now) === "available" ? "expected_free" : "unconfirmed",
      })),
  );
  // Rank single-stop itineraries using only local distance estimates and the tab's timetable.
  const candidates =
    km <= reachable || !v?.battery_kwh || b.permitted_road_distance_km
      ? []
      : options
          .flatMap((o) => {
            const c = s.stations[o.station_id - 1].chargers.find((c) => c.id === o.charger_id)!;
            const power = Math.min(
              c.power_kw,
              (c.charger_type === "AC" ? v.max_ac_kw : v.max_dc_kw) ?? 0,
            );
            const leg = 1.25 * distance(b.origin_lat, b.origin_lng, o.lat, o.lng),
              last = 1.25 * o.distance_km;
            const arrival = b.battery_percent - (100 * leg) / range;
            const target = Math.ceil(15 + (100 * last) / range);
            if (
              !power ||
              c.status !== "available" ||
              leg > reachable ||
              target > 100 ||
              target <= arrival ||
              !v.battery_kwh
            )
              return [];
            const energy = round((v.battery_kwh * (target - arrival)) / 100);
            const charging = Math.ceil((66 * energy) / power),
              reserved = 15 * Math.ceil((charging + 5) / 15);
            const elapsed = Math.round((leg * 60) / speed);
            const eta = at + elapsed * minute;
            let wait = 0;
            while (
              wait <= 120 &&
              !fits(s, c, eta + wait * minute, eta + (wait + reserved) * minute)
            )
              wait += 5;
            if (wait > 120) return [];
            return [
              {
                ...o,
                arrival_at: iso(eta),
                arrival_minutes: elapsed,
                arrival_soc: Math.floor(arrival),
                departure_soc: target,
                detour_km: round(Math.max(0, leg + last - km)),
                price_per_kwh: c.price_per_kwh,
                estimated_cost: round(c.price_per_kwh * energy),
                energy_kwh: energy,
                charging_minutes: charging,
                reserved_minutes: reserved,
                predicted_wait_minutes: wait,
                distance_from_previous_km: round(leg),
                availability: wait ? "wait_expected" : "expected_free",
                reason: "Estimated feasible stop",
              },
            ];
          })
          .sort(
            (a, b) =>
              a.reserved_minutes +
                a.predicted_wait_minutes +
                (a.detour_km * 60) / speed -
                (b.reserved_minutes + b.predicted_wait_minutes + (b.detour_km * 60) / speed) ||
              a.detour_km - b.detour_km ||
              a.estimated_cost - b.estimated_cost,
          );
  const stop = candidates[0];
  const destinationChargers: Schema["DestinationChargerOut"][] = [];
  if (km <= (range * b.battery_percent) / 100) {
    for (const o of options.sort((a, b) => a.distance_km - b.distance_km)) {
      if (destinationChargers.some((item) => item.station_id === o.station_id)) continue;
      const station = s.stations[o.station_id - 1];
      const extra = o.distance_km * 1.25;
      const arrival = at + (minutes + Math.ceil((60 * extra) / speed)) * minute;
      const free = options.find(
        (item) =>
          item.station_id === o.station_id &&
          fits(
            s,
            station.chargers.find((c) => c.id === item.charger_id)!,
            arrival,
            arrival + 30 * minute,
          ),
      );
      destinationChargers.push({
        ...(free ?? o),
        distance_km: round(extra),
        arrival_at: iso(arrival),
        availability: free ? "expected_free" : "wait_expected",
      });
      if (destinationChargers.length === 2) break;
    }
  }
  return {
    depart_at: iso(at),
    road_distance_km: km,
    travel_minutes: minutes,
    reachable_km: reachable,
    enough_range: km <= reachable,
    journey_feasible: km <= reachable || !!stop,
    total_journey_minutes:
      minutes +
      (stop
        ? stop.reserved_minutes +
          stop.predicted_wait_minutes +
          Math.ceil((stop.detour_km * 60) / speed)
        : 0),
    destination_soc: Math.floor(
      stop
        ? stop.departure_soc - (125 * stop.distance_km) / range
        : Math.max(0, b.battery_percent - (100 * km) / range),
    ),
    planned_road_distance_km: round(km + (stop?.detour_km ?? 0)),
    distance_source: "sandbox",
    eta_source: "sandbox",
    route: [
      [b.origin_lng, b.origin_lat],
      ...(stop ? [[stop.lng, stop.lat]] : []),
      [b.destination_lng, b.destination_lat],
    ],
    route_options: [],
    route_distances_km: [km],
    stops: stop ? [stop] : [],
    recommendations: candidates.slice(0, 3),
    destination_chargers: destinationChargers,
    assumptions:
      "Sandbox estimate using entered distance or straight-line distance × 1.25. No live traffic.",
    planning_message: stop
      ? "One charging stop protects the 15% reserve."
      : km > reachable
        ? "Charge before departure or select a shorter leg."
        : "Estimated direct trip with a 15% reserve.",
  };
}
export function route(
  s: State,
  path: string,
  params: URLSearchParams,
  b: Form,
  post: boolean,
  now: number,
) {
  const p = path.split("/"),
    v = s.vehicles[s.role];
  const role = driver(s.role) ? "driver" : s.role === "planner" ? "planner" : "operator";
  const detail = (st: Station) => {
    const chargers = st.chargers.map((c) => ({
      ...c,
      status: status(s, c, now),
      compatible:
        !v ||
        (v.connectors.includes(c.connector as Schema["Connector"]) &&
          (!c.supported_brands?.length || c.supported_brands.includes(v.brand ?? ""))),
      last_seen_at: iso(now),
    }));
    const [a, d] = (params.get("near") || "").split(",").map(Number);
    const filtered = chargers.filter(
      (c) =>
        (!params.get("connector") || c.connector === params.get("connector")) &&
        c.power_kw >= Number(params.get("min_power_kw")),
    );
    return {
      ...st,
      operator_id: st.corridor_km == null ? 2 : 1,
      chargers,
      candidate_h3: st.key,
      nearby_places: s.nearby[st.id] ?? [],
      mapped_places: [],
      distance_km: d ? distance(st.lat, st.lng, a, d) : null,
      charger_count: filtered.length,
      free_charger_count: filtered.filter((c) => c.status === "available" && c.compatible).length,
      price_from: Math.min(...filtered.map((c) => c.price_per_kwh)),
      compatibility_label: filtered.some((c) => c.compatible) ? "Compatible" : "Check connector",
      amenities_rating: st.amenities.join(" · "),
    };
  };
  if (path === "/auth/me")
    return {
      role,
      id: 1,
      name: s.role === "guest" ? s.guest?.name : "Sandbox " + s.role,
      email: s.role + "@example.invalid",
      ...(s.role === "guest" ? s.guest : {}),
      needs_vehicle: role === "driver" && !v,
    };
  if (path === "/auth/vehicle-catalogue") return catalogue;
  if (path === "/rules")
    return {
      now: iso(now),
      slot_minutes: 30,
      slot_alignment_minutes: 15,
      min_lead_minutes: 0,
      max_lead_minutes: 120,
      deposit_amount: 75,
      grace_minutes: 10,
      checkin_opens_before_minutes: 120,
    };
  if (path === "/stations")
    return s.stations
      .map(detail)
      .filter(
        (t) =>
          t.charger_count &&
          (!params.has("corridor") || t.corridor_km != null) &&
          (!params.has("near") || t.distance_km! <= Number(params.get("radius_km"))),
      )
      .sort(
        (a, b) => (a.distance_km ?? a.corridor_km ?? 0) - (b.distance_km ?? b.corridor_km ?? 0),
      );
  if (p[1] === "stations") return detail(s.stations[+p[2] - 1]);
  if (p[1] === "chargers")
    return s.stations.flatMap((st) => detail(st).chargers).find((c) => c.id === +p[2]);
  if (path === "/places/search")
    return s.stations.filter((st) =>
      (st.name + st.address).toLowerCase().includes(b.query.toLowerCase()),
    );
  if (role === "operator" && p[1] === "operator") return operator(s, p, b, now);
  if (role === "planner") {
    if (path === "/analytics/registrations") return registrations(now);
    if (path === "/analytics/stations") return s.stations.map(detail);
    if (path === "/analytics/recommendations") return recommendations(s, now);
    if (path === "/analytics/digital-twin") return study(s, b, now);
  }
  if (role === "driver") {
    if (path === "/trips") return trip(s, b, now);
    if (path === "/auth/vehicles") {
      if (!post) return v ? [{ ...v, id: 1, active: true }] : [];
      const vehicle = b as unknown as Schema["VehicleInput"];
      s.vehicles[s.role] = vehicle;
      return { ...vehicle, id: 1, active: true };
    }
    if (path === "/reservations/me")
      return s.bookings
        .filter((r) => r.owner === s.role)
        .reverse()
        .map((r) => reservation(s, r));
    if (path.startsWith("/reservations/unmet/")) {
      s.misses[+p[3] - 1].reason = "distance";
      return {};
    }
    if (p[1] === "reservations") {
      if (!Number(p[2])) return book(s, b, path, now);
      const r = s.bookings.find((r) => r.id === +p[2] && r.owner === s.role);
      if (!r || r.status !== "booked") fail("Booking unavailable.");
      if (p[3] === "cancel") r.status = "cancelled";
      else if (p[3] === "check-in" && b.qr_token === "sandbox-" + r.id) begin(s, r, now);
      else fail("Invalid charging pass.");
      return reservation(s, r);
    }
  }
  fail("Unavailable in this sandbox role.");
}
export async function handle(req: Request) {
  try {
    const url = new URL(req.url),
      path = url.pathname.split("/api/v1")[1];
    const post = req.method === "POST",
      body = post && req.body ? await req.json() : {};
    const s = read(),
      now = Date.now();
    if (!s || process.env.NEXT_PUBLIC_SANDBOX !== "true")
      return Response.json({ detail: "Session ended." }, { status: 403 });
    if (tick(s, now)) save(s, false);
    const data = route(s, path, url.searchParams, body, post, now);
    if (
      post &&
      !["/reservations/quote", "/places/search", "/analytics/digital-twin", "/trips"].includes(path)
    )
      save(s);
    return Response.json(data);
  } catch (e) {
    return Response.json(
      { detail: e instanceof Error ? e.message : "Sandbox error" },
      { status: 422 },
    );
  }
}
