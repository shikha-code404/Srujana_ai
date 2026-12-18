"""Bounded route-wide SOC search. Every evaluated leg uses directed road distance."""

import heapq
from datetime import timedelta
from itertools import count
from math import cos, hypot, radians

from app.services.charging import estimate
from app.services.compatibility import matches


def km_between(a, b):
    """Local approximation for the Pune pilot, in (latitude, longitude) order."""
    return 111.32 * hypot(a[0] - b[0], (a[1] - b[1]) * cos(radians(a[0])))


def supported_point(point, mode):
    pune = (18.5308, 73.8475)
    if km_between(point, pune) <= 30:
        return True
    if mode != "intercity":
        return False
    # Pilot coverage follows the corridor, including the approach into Mumbai.
    spine = [
        pune,
        (18.60, 73.75),
        (18.735, 73.675),
        (18.7546, 73.4062),
        (18.826, 73.28),
        (18.9894, 73.1175),
        (19.06, 73.0),
        (19.076, 72.878),
    ]
    scale = cos(radians(point[0]))
    for a, b in zip(spine, spine[1:], strict=False):
        x, y = b[0] - a[0], (b[1] - a[1]) * scale
        t = ((point[0] - a[0]) * x + (point[1] - a[1]) * scale * y) / (x * x + y * y)
        t = max(0, min(1, t))
        if km_between(point, (a[0] + t * x, a[1] + t * (b[1] - a[1]))) <= 20:
            return True
    return False


def corridor_candidates(rows, geometry, vehicle):
    """Spatial prefilter only; feasibility and detours use the road matrix afterwards."""
    scale = cos(radians(geometry[0][1]))
    path = [(lng * scale * 111.32, lat * 111.32) for lng, lat in geometry]
    segments, cumulative = [], 0.0
    for a, b in zip(path, path[1:], strict=False):
        length = hypot(b[0] - a[0], b[1] - a[1])
        if length:
            segments.append((a, b, length, cumulative))
            cumulative += length
    ranked = []
    for station, lat, lng in rows:
        if not any(matches(c, vehicle) for c in station.chargers):
            continue
        x, y = lng * scale * 111.32, lat * 111.32
        nearest = (float("inf"), 0)
        for a, b, length, start in segments:
            t = min(
                1, max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length**2)
            )
            distance = hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]))
            if distance < nearest[0]:
                nearest = distance, start + t * length
        margin = min(2, max(0.5, cumulative * 0.03))
        if nearest[0] <= 12 and margin <= nearest[1] <= cumulative - margin:
            ranked.append((nearest[1], nearest[0], station, lat, lng))
    ranked.sort(key=lambda item: (item[0], item[1]))
    if len(ranked) > 24:
        buckets = [[] for _ in range(12)]
        for row in ranked:
            buckets[min(11, int(row[0] / max(cumulative, 0.001) * 12))].append(row)
        selected = [r for bucket in buckets for r in sorted(bucket, key=lambda r: r[1])[:2]]
        remaining = [r for r in ranked if r not in selected]
        ranked = sorted(
            selected + sorted(remaining, key=lambda r: r[1])[: 24 - len(selected)],
            key=lambda r: r[0],
        )
    return [(s, lat, lng) for _, _, s, lat, lng in ranked]


def choose_journey(body, vehicle, candidates, matrix, schedules, direct_km, now, speed_kmh=None):
    speed = speed_kmh or body.average_speed_kmh
    destination = len(matrix) - 1
    serial = count()
    # score, serial, node, SOC, elapsed minutes, cost, driven distance, stops
    queue = [(0.0, next(serial), 0, body.battery_percent, 0.0, 0.0, 0.0, [])]
    labels, alternatives, best = {}, {}, None
    expansions = 0
    while queue and expansions < 240:
        score, _, node, soc, elapsed, cost, driven, stops = heapq.heappop(queue)
        expansions += 1
        leg = matrix[node][destination]
        if leg is not None and soc - leg / body.full_range_km * 100 >= 15 - 1e-8:
            minutes = elapsed + leg / speed * 60
            option = (
                minutes + cost * 0.05,
                minutes,
                soc - leg / body.full_range_km * 100,
                driven + leg,
                stops,
            )
            if best is None or option[0] < best[0]:
                best = option
        for index in range(node + 1, destination):
            station = candidates[index - 1][0]
            leg, onward, via_origin = (
                matrix[node][index],
                matrix[index][destination],
                matrix[0][index],
            )
            if leg is None or onward is None or via_origin is None or min(via_origin, onward) < 0.5:
                continue
            detour = max(0, via_origin + onward - direct_km)
            if detour > max(15, direct_km * 0.25):
                continue
            arrival_soc = soc - leg / body.full_range_km * 100
            if arrival_soc < 15 - 1e-8:
                continue
            arrival_minutes = elapsed + leg / speed * 60
            arrival = now + timedelta(minutes=arrival_minutes)
            for charger in station.chargers:
                if not matches(charger, vehicle) or charger.status in ("offline", "faulty"):
                    continue
                for target in sorted(
                    {80.0, 100.0, min(100.0, 17 + onward / body.full_range_km * 100)}
                ):
                    if target <= arrival_soc:
                        continue
                    try:
                        plan = estimate(
                            charger, vehicle, current_soc=max(0, arrival_soc), target_soc=target
                        )
                    except ValueError:
                        plan = None
                    wait = schedules[charger.id].wait(
                        arrival, plan["reserved_minutes"] if plan else 30
                    )
                    stop = dict(
                        station_id=station.id,
                        name=station.name,
                        charger_id=charger.id,
                        detour_km=round(detour, 2),
                        price_per_kwh=float(charger.price_per_kwh),
                        charging_minutes=plan["charging_minutes"] if plan else None,
                        reserved_minutes=plan["reserved_minutes"] if plan else None,
                        predicted_wait_minutes=wait,
                        arrival_soc=round(arrival_soc, 2),
                        departure_soc=round(target, 2) if plan else None,
                        energy_kwh=plan["energy_kwh"] if plan else None,
                        estimated_cost=plan["estimated_cost"] if plan else None,
                        distance_from_previous_km=round(leg, 2),
                        arrival_minutes=round(arrival_minutes),
                        availability="Recorded schedule estimate; confirm a slot"
                        if wait is not None
                        else "Bay release or waiting time unknown",
                        reason="Compatible candidate; confirm vehicle capacity and charging limit"
                        if not plan
                        else "Compatible and reachable with 15% reserve",
                    )
                    if node == 0:
                        old = alternatives.get(station.id)
                        if old is None or (
                            wait is None,
                            (wait or 0) + (stop["charging_minutes"] or 10000),
                        ) < (
                            old["predicted_wait_minutes"] is None,
                            (old["predicted_wait_minutes"] or 0)
                            + (old["charging_minutes"] or 10000),
                        ):
                            alternatives[station.id] = stop
                    if plan is None or wait is None:
                        continue
                    minutes = arrival_minutes + wait + plan["reserved_minutes"]
                    new_cost = cost + plan["estimated_cost"]
                    new_score = minutes + new_cost * 0.05
                    label = (index, round(target, 2), int(minutes // 15))
                    if new_score >= labels.get(label, float("inf")):
                        continue
                    labels[label] = new_score
                    heapq.heappush(
                        queue,
                        (
                            new_score,
                            next(serial),
                            index,
                            target,
                            minutes,
                            new_cost,
                            driven + leg,
                            [*stops, stop],
                        ),
                    )

    def preference(stop):
        wait = stop["predicted_wait_minutes"]
        return (
            wait is None,
            (wait or 0) + stop["detour_km"] / speed * 60,
            stop["price_per_kwh"],
            -stop["distance_from_previous_km"],
        )

    ranked = sorted(alternatives.values(), key=preference)[:3]
    if best:
        _, minutes, soc, distance, itinerary = best
        return dict(
            stops=itinerary or ranked,
            recommendations=ranked,
            journey_feasible=True,
            total_journey_minutes=round(minutes),
            destination_soc=round(soc, 2),
            planned_road_distance_km=round(distance, 2),
            planning_message=(
                f"Complete itinerary with {len(itinerary)} charging stop(s), "
                "retaining 15% reserve on every leg."
            )
            if itinerary
            else "Destination is reachable without charging. Listed stops are optional.",
        )
    return dict(
        stops=ranked,
        recommendations=ranked,
        journey_feasible=False,
        total_journey_minutes=None,
        destination_soc=None,
        planned_road_distance_km=None,
        planning_message="No complete itinerary satisfies reserve, limits and availability. "
        "Candidates do not confirm the onward journey. Check your profile or departure charge.",
    )
