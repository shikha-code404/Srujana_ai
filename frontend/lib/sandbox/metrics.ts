import { type State, type Station, day, minute, midnight, status, progress, iso } from "./state";
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export function dashboard(s: State, st: Station, now: number) {
  const start = midnight(now);
  const records = s.bookings.filter((r) => Math.floor(r.bay / 100) === st.id);
  const misses = s.misses.filter((m) => m.station === st.id && m.at >= now - 7 * day);
  const history = Array.from({ length: 14 }, (_, i) => {
    const t = start + (i - 13) * day;
    const done = records.filter((r) => r.finished && r.finished >= t && r.finished < t + day);
    return {
      day: iso(t + 330 * minute).slice(0, 10),
      completed_sessions: done.length,
      energy_kwh: sum(done.map((r) => r.delivered!)),
      revenue: sum(done.map((r) => r.delivered! * r.price)),
      unmet_requests: s.misses.filter((m) => m.station === st.id && m.at >= t && m.at < t + day)
        .length,
    };
  });
  const hour = (t: number) => new Date(t + 330 * minute).getUTCHours();
  const hourly = Array.from({ length: 24 }, (_, h) => {
    const t = start + h * 60 * minute;
    const pct = (planned: boolean) =>
      (100 *
        sum(
          records
            .filter((r) => !["cancelled", "expired"].includes(r.status) && (planned || r.started))
            .map((r) =>
              Math.max(
                0,
                Math.min(t + 60 * minute, planned ? r.end : (r.finished ?? now)) -
                  Math.max(t, planned ? r.start : r.started!),
              ),
            ),
        )) /
      (60 * minute * st.chargers.length);
    return {
      hour: h,
      utilisation_pct: pct(false),
      scheduled_pct: pct(true),
      revenue: sum(
        records
          .filter((r) => r.finished && hour(r.finished) === h && r.finished >= start)
          .map((r) => r.delivered! * r.price),
      ),
    };
  });
  const peak = hourly.reduce((a, b) => (a.scheduled_pct > b.scheduled_pct ? a : b));
  const chargers = st.chargers.map((c) => {
    const list = records.filter(
      (r) => r.bay === c.id && r.end > start && r.start < start + day + 120 * minute,
    );
    const occupied = records.find((r) => r.bay === c.id && r.started && !r.cleared);
    const next = list.filter((r) => r.status === "booked").sort((a, b) => a.start - b.start)[0];
    return {
      ...c,
      status: status(s, c, now),
      next_reservation_at: next ? iso(next.start) : null,
      bay_occupied_since: occupied ? iso(occupied.started!) : null,
      charging_finished: !!occupied?.finished,
      bay_release_required: !!occupied?.finished,
      overstay_minutes: occupied ? Math.max(0, Math.floor((now - occupied.end) / minute)) : 0,
      reservations: list
        .filter((r) => !r.walk)
        .map((r) => ({
          id: r.id,
          start: iso(r.start),
          end: iso(r.end),
          status: r.status,
          driver_name: r.owner === "visitor" ? "Pilot driver" : "Your booking",
        })),
      sessions: list
        .filter((r) => r.started)
        .map((r) => ({
          id: r.id,
          start: iso(r.started!),
          end: r.finished ? iso(r.finished) : null,
          open: !r.finished,
          walk_in: !!r.walk,
          energy_kwh: progress(r, now).energy,
          revenue: progress(r, now).energy * r.price,
        })),
    };
  });
  const groups = new Map<string, { connector: string; reason: string; requests: number }>();
  for (const { connector, reason } of misses) {
    const key = connector + reason;
    const group = groups.get(key) ?? { connector, reason, requests: 0 };
    group.requests++;
    groups.set(key, group);
  }
  const unmet = Array.from(groups.values());
  const weekend = (t: number) => [0, 6].includes(new Date(t + 330 * minute).getUTCDay());
  const comparable = history
    .slice(0, -1)
    .filter((d) => weekend(Date.parse(d.day)) === weekend(start + day));
  const outlookHours = hourly.map(
    ({ hour: h }) =>
      records.filter(
        (r) =>
          r.finished &&
          hour(r.start) === h &&
          comparable.some((d) => d.day === iso(r.start + 330 * minute).slice(0, 10)),
      ).length,
  );
  const walks = records.filter((r) => r.walk && r.started && r.started > now - 7 * day);
  const activity = records
    .filter((r) => r.walk)
    .map((r) => ({
      ...r.arrival,
      bay: chargers.find((c) => c.id === r.bay)?.code,
      started_at: iso(r.started!),
      ended_at: r.finished ? iso(r.finished) : null,
      delivered_kwh: progress(r, now).energy,
      amount: progress(r, now).energy * r.price,
    }));
  const usage = chargers.map((c) => {
    const done = records.filter((r) => r.bay === c.id && r.finished);
    return {
      charger_id: c.id,
      sessions: done.length,
      minutes: sum(done.map((r) => r.minutes ?? 0)),
      revenue: sum(done.map((r) => r.delivered! * r.price)),
    };
  });
  return {
    bay_usage: usage,
    occupancy_by_hour: hourly.map((h) => Math.round(h.utilisation_pct)),
    simulated_sessions: sum(usage.map((u) => u.sessions)),
    walk_in_activity: activity,
    history,
    station_id: st.id,
    station_name: st.name,
    now: iso(now),
    day_start: iso(start),
    day_end: iso(start + day),
    walkin_buffer_minutes: 5,
    walkin_time_factor: 1.1,
    chargers,
    hourly,
    walk_in_arrivals: s.queue.filter((q) => q.station === st.id),
    unmet,
    unmet_by_hour: hourly.map((h) => ({
      hour: h.hour,
      requests: misses.filter((m) => hour(m.at) === h.hour).length,
    })),
    expansion: {
      suggested: misses.length >= 10,
      reason: misses.length + " missed requests in seven days. Review busy connectors.",
    },
    kpis: {
      revenue: history[13].revenue,
      unmet_7d: misses.length,
      peak_occupancy_pct: peak.scheduled_pct,
      peak_at: iso(start + peak.hour * 60 * minute),
      utilisation_pct: sum(hourly.map((h) => h.utilisation_pct)) / 24,
      measured_walk_ins_7d: walks.length,
      mean_walk_in_wait_minutes: walks.length
        ? sum(walks.map((r) => (r.start - r.created) / minute)) / walks.length
        : null,
    },
    outlook: {
      day: iso(start + day + 330 * minute).slice(0, 10),
      comparison_days: comparable.length,
      peak_hour: outlookHours.indexOf(Math.max(...outlookHours)),
      expected_utilisation_pct:
        (sum(outlookHours) * 100) / (comparable.length * st.chargers.length * 36),
      average_daily_revenue: sum(comparable.map((d) => d.revenue)) / comparable.length,
    },
  };
}
export function recommendations(s: State, now: number) {
  return s.stations
    .filter((st) =>
      ["Pune", "Lonavala", "Talegaon", "Khalapur", "Panvel", "Kamshet"].includes(st.short_name),
    )
    .map((st) => {
      const { kpis } = dashboard(s, st, now);
      const fast = st.chargers.filter(
        (c) => c.connector === "CCS2" && c.status === "available",
      ).length;
      const parts = [
        ["Unmet requests", Math.min(45, kpis.unmet_7d * 2), 45],
        ["Bay use", Math.min(35, kpis.utilisation_pct), 35],
        ["Fast charger gap", 20 / (1 + fast), 20],
      ] as const;
      return {
        ...st,
        label: st.short_name,
        district: st.id === 5 || st.id === 6 ? "Raigad" : "Pune",
        h3_index: st.key,
        boundary: Array.from({ length: 6 }, (_, i) => [
          st.lat + 0.009 * Math.sin((i * Math.PI) / 3),
          st.lng + 0.009 * Math.cos((i * Math.PI) / 3),
        ]),
        score: Math.round(sum(parts.map((p) => p[1]))),
        score_parts: parts.map(([label, points, max_points]) => ({
          key: label,
          label,
          points,
          max_points,
          available: true,
          sample_input: true,
        })),
        projected_4w_growth_pct: 12,
        nearby_fast_chargers: fast,
        ...kpis,
        utilisation_7d_pct:
          (sum(
            s.bookings
              .filter(
                (r) => r.started && r.started >= now - 7 * day && Math.floor(r.bay / 100) === st.id,
              )
              .map((r) => (r.finished ?? now) - r.started!),
          ) *
            100) /
          (7 * day * st.chargers.length),
        mean_booking_start_delay_minutes: null,
        registration_source: "sample",
        charger_count: st.chargers.length,
        dc_charger_count: fast,
        power_kw: 60,
        payback_years_low: Math.round(9000000 / (5 * 140 * 365)) / 10,
        payback_years_high: Math.round(9000000 / (5 * 70 * 365)) / 10,
        payback_assumptions: {
          capex_inr_per_bay: 900000,
          margin_inr_per_kwh: 5,
          kwh_per_bay_day_low: 70,
          kwh_per_bay_day_high: 140,
        },
        traffic_index: 0.7,
        access_index: 0.8,
        station_ids: [st.id],
        window_start: iso(now - 7 * day),
        window_end: iso(now),
        registration_through: iso(now).slice(0, 10),
      };
    })
    .sort((a, b) => b.score - a.score);
}
export function registrations(now: number) {
  const date = new Date(now);
  const month = (i: number) =>
    iso(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + i, 1)).slice(0, 10);
  return ["4W", "2W", "3W"].map((vehicle_class, j) => {
    const count = (i: number) =>
      Math.round([550, 1800, 175][j] * (1 + i * 0.01 + 0.05 * Math.sin((i * Math.PI) / 6)));
    return {
      district: "Pune",
      vehicle_class,
      sample: true,
      history: Array.from({ length: 36 }, (_, i) => ({
        month: month(i - 36),
        count: count(i - 36),
      })),
      forecast: Array.from({ length: 24 }, (_, i) => ({
        month: month(i),
        predicted: count(i),
        lower: Math.floor(count(i) * 0.85),
        upper: Math.ceil(count(i) * 1.15),
      })),
      backtest_mae: null,
      seasonal_naive_mae: null,
    };
  });
}
