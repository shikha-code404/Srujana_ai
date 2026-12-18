"use client";
import { quantity } from "@/lib/format";

import { useState } from "react";
import { AlertTriangle, Wrench } from "lucide-react";
import { EmptyState } from "@/components/States";
import StatusChip from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, unwrap, type BoardCharger, type Dashboard } from "@/lib/api";
import { formatDay, formatTime, formatRupees } from "@/lib/format";

type View = "near" | "day";
type Session = BoardCharger["sessions"][number];

function interval(start: string, end: string, today: string) {
  const label = (time: string) =>
    formatDay(time) === today ? formatTime(time) : formatDay(time) + " " + formatTime(time);
  return label(start) + " – " + label(end);
}

function SessionRow({ session, today }: { session: Session; today: string }) {
  const minutes = Math.round((Date.parse(session.end) - Date.parse(session.start)) / 60000);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm tabular-nums">
      <div>
        <p className="font-semibold text-pine">{interval(session.start, session.end, today)}</p>
        <p className="text-xs text-muted-ink">
          {session.walk_in ? "Walk-in" : "Booked session"} · {minutes} min
        </p>
      </div>
      <div className="flex flex-col-reverse items-end sm:flex-row sm:items-center sm:gap-3">
        <span className="text-xs text-muted-ink sm:text-sm">
          {quantity(session.energy_kwh)} kWh
        </span>
        <span className="min-w-16 text-right font-semibold">{formatRupees(session.revenue)}</span>
      </div>
    </li>
  );
}

function BaySchedule({
  charger,
  data,
  view,
}: {
  charger: BoardCharger;
  data: Dashboard;
  view: View;
}) {
  const [expanded, setExpanded] = useState(false);
  const now = Date.parse(data.now);
  const today = formatDay(now);
  const active = charger.sessions.find((s) => s.open);
  const finished = charger.sessions
    .filter((s) => !s.open)
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end));
  const pending = charger.reservations.filter(
    (r) => r.status !== "completed" && Date.parse(r.end) > now,
  );
  const bookings = pending.filter(
    (r) => view === "near" || Date.parse(r.start) < Date.parse(data.day_end),
  );
  const nextIndex = bookings.findIndex((r) => Date.parse(r.start) > now);
  const visible = view === "day" || nextIndex < 0 ? bookings : bookings.slice(0, nextIndex + 1);
  const recent = finished[0];
  return (
    <div className="px-3.5 py-3 sm:px-4">
      {active && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1 rounded-xl bg-pine px-3 py-2.5 text-sm text-paper">
          <div>
            <p className="font-semibold">{active.walk_in ? "Walk-in charging" : "Charging now"}</p>
            <p className="text-xs text-paper/85">
              Started {formatTime(active.start)} · {quantity(active.energy_kwh)} kWh so far
            </p>
          </div>
          <strong>
            {Date.parse(active.end) > now ? "Est. finish " + formatTime(active.end) : "Finishing"}
          </strong>
        </div>
      )}
      <ul aria-label={`Bookings for ${charger.code}`} className="grid gap-1.5">
        {visible.map((r, index) => {
          const current = Date.parse(r.start) <= now;
          const state = current
            ? r.status === "checked_in"
              ? "Checked in"
              : "Reserved now"
            : index === nextIndex
              ? "Next booking"
              : "Booked";
          return (
            <li
              key={r.id}
              data-testid="booking-bar"
              aria-label={`${state}, ${r.driver_name}, ${interval(r.start, r.end, today)}`}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border-l-4 border-teal-ink bg-avail-soft px-3 py-2 text-sm text-teal-ink"
            >
              <div className="min-w-0">
                <p className="text-xs">{state}</p>
                <p className="font-semibold break-words">{r.driver_name}</p>
              </div>
              <strong className="tabular-nums">{interval(r.start, r.end, today)}</strong>
            </li>
          );
        })}
      </ul>
      {!visible.length && (
        <p className="text-sm font-medium text-muted-ink">
          {active
            ? "No upcoming bookings in this view"
            : view === "day"
              ? "No more bookings today"
              : "No upcoming bookings"}
        </p>
      )}
      {view === "near" && recent && (
        <p className="mt-2 text-xs text-muted-ink">
          Last session ended {formatTime(recent.end)} · {quantity(recent.energy_kwh)} kWh
        </p>
      )}
      {view === "day" && finished.length > 0 && (
        <div className="mt-3 border-t border-warm-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-ink">
            <h4 className="font-semibold text-pine">Completed sessions ({finished.length})</h4>
            <span>Latest first</span>
          </div>
          <ul
            aria-label={`Charging sessions for ${charger.code}`}
            className="divide-y divide-warm-border"
          >
            {(expanded ? finished : finished.slice(0, 3)).map((s) => (
              <SessionRow key={s.id} session={s} today={today} />
            ))}
          </ul>
          {finished.length > 3 && (
            <button
              type="button"
              className="min-h-9 text-sm font-semibold text-burnt underline-offset-4 hover:underline"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show fewer sessions" : `Show all ${finished.length} sessions`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const HOUR = 3600000;

function timetableRange(start: string, end: string, today: string) {
  if (formatDay(start) !== formatDay(end)) return interval(start, end, today);
  const from = formatTime(start);
  const to = formatTime(end);
  const suffix = from.match(/\s[ap]m$/i)?.[0];
  const shortStart = suffix && to.endsWith(suffix) ? from.slice(0, -suffix.length) : from;
  return shortStart + "–" + to;
}

function Timetable({ data, view }: { data: Dashboard; view: View }) {
  const now = Date.parse(data.now);
  const start = Date.parse(data.day_start);
  const currentHour = Math.floor((now - start) / HOUR);
  const first = view === "day" ? 0 : currentHour;
  const count = view === "day" ? 24 : 4;
  const today = formatDay(now);
  const columns = data.chargers.map((bay) => {
    const bookings = bay.reservations
      .filter((r) => r.status !== "completed")
      .map((r) => ({
        id: "b" + r.id,
        start: r.start,
        end: r.end,
        title: r.driver_name,
        detail: r.status === "checked_in" ? "Checked in" : "Booking",
        style: "bg-avail-soft text-teal-ink border-teal-ink",
      }));
    const charges = bay.sessions.map((s) => ({
      id: "s" + s.id,
      start: s.start,
      end: s.end,
      title: s.open ? "Charging now" : s.walk_in ? "Walk-in" : "Booked session",
      detail: s.open ? "End estimated" : s.energy_kwh + " kWh · " + formatRupees(s.revenue),
      style: s.open
        ? "bg-pine text-paper border-pine"
        : "bg-limestone text-pine border-warm-border",
    }));
    return [...bookings, ...charges].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  });
  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs text-muted-ink">
        Times in IST · A dash means no scheduled activity.
      </p>
      <div
        key={view}
        className="max-h-[60vh] overflow-auto rounded-xl border border-warm-border"
        tabIndex={0}
        role="region"
        aria-label="Scrollable bay timetable"
      >
        <table
          aria-label="Bay timetable"
          className="w-full table-fixed border-separate border-spacing-0 text-left text-xs tabular-nums sm:text-sm"
          style={{ minWidth: 66 + data.chargers.length * 116 }}
        >
          <thead className="sticky top-0 z-10 bg-pine text-paper">
            <tr>
              <th scope="col" className="w-16 p-2 sm:w-24 sm:p-3">
                Time
              </th>
              {data.chargers.map((c) => (
                <th key={c.id} scope="col" className="p-2 sm:p-3">
                  Bay {c.code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: count }, (_, i) => {
              const hour = first + i;
              const time = start + hour * HOUR;
              const cells = columns.map((items) =>
                items.filter(
                  (item) =>
                    Date.parse(item.start) < time + HOUR &&
                    Date.parse(item.end) > (view === "near" && i === 0 ? now : time),
                ),
              );
              if (view === "day" && hour !== currentHour && cells.every((cell) => !cell.length))
                return null;
              return (
                <tr key={hour} className={hour === currentHour ? "bg-amber-50" : ""}>
                  <th
                    scope="row"
                    className="border-b border-warm-border p-2 align-top font-semibold sm:p-3"
                  >
                    {hour >= 24 && <span className="block text-xs">Tomorrow</span>}
                    {formatTime(time).replace(":00", "")}
                    {hour === currentHour && <span className="block text-burnt">Now</span>}
                  </th>
                  {cells.map((items, j) => (
                    <td
                      key={data.chargers[j].id}
                      className="border-b border-l border-warm-border p-1 align-top sm:p-2"
                    >
                      {!items.length && (
                        <span className="block p-1 text-center text-muted-ink">—</span>
                      )}
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className={
                            "mb-1 rounded-md border-l-2 p-1.5 last:mb-0 sm:p-2 " + item.style
                          }
                        >
                          <strong className="block break-words">{item.title}</strong>
                          <div>{timetableRange(item.start, item.end, today)}</div>
                          <div className="mt-0.5 text-xs">{item.detail}</div>
                        </div>
                      ))}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {view === "day" && (
        <p className="mt-2 text-xs text-muted-ink">
          Empty hours are hidden except for the current hour.
        </p>
      )}
    </div>
  );
}

export default function ChargerBoard({
  data,
  connected,
  onChange,
}: {
  data: Dashboard;
  connected: boolean;
  onChange: () => void;
}) {
  const [view, setView] = useState<View>("near");
  const [timetable, setTimetable] = useState(true);
  const [target, setTarget] = useState<BoardCharger | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const repairing = target?.status === "faulty";

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setError(undefined);
    const options = { params: { path: { charger_id: target.id } } };
    try {
      if (releasing) {
        await unwrap(
          api.POST("/api/v1/operator/chargers/{charger_id}/release-bay", {
            ...options,
            body: { bay_confirmed_clear: true },
          }),
        );
        setNotice(`${target.code} bay confirmed clear.`);
        setTarget(null);
        onChange();
        return;
      }
      const result = await unwrap(
        repairing
          ? api.POST("/api/v1/operator/chargers/{charger_id}/repair", options)
          : api.POST("/api/v1/operator/chargers/{charger_id}/fault", options),
      );
      const moved = result.moved_reservation_ids?.length ?? 0;
      const cancelled = result.cancelled_reservation_ids?.length ?? 0;
      setNotice(
        repairing
          ? `${target.code} repaired.`
          : `${target.code} marked faulty. Bookings moved: ${moved}, cancelled and refunded: ${cancelled}.`,
      );
      setTarget(null);
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-3.5 rounded-3xl border border-warm-border bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D0C0] pb-3">
        <div>
          <h2 className="font-serif text-3xl font-normal text-pine">Bay schedule</h2>
          <p className="text-xs text-[#5C6158] tabular-nums">
            {connected ? "● Live" : "○ Reconnecting…"} · updated {formatTime(data.now)} IST
          </p>
        </div>
        <NativeSelect
          aria-label="Schedule layout"
          value={timetable ? "table" : "list"}
          onChange={(e) => setTimetable(e.target.value === "table")}
        >
          <NativeSelectOption value="list">List</NativeSelectOption>
          <NativeSelectOption value="table">Timetable</NativeSelectOption>
        </NativeSelect>
        <div
          role="group"
          aria-label="Schedule range"
          className="inline-flex gap-1 rounded-lg border border-[#D8D0C0] bg-[#EAE3D3] p-1"
        >
          {(["near", "day"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`min-h-8 rounded-[6px] px-3 text-xs font-semibold transition sm:text-sm ${
                view === v ? "bg-[#1E2C26] text-[#FAF7EE]" : "text-[#5C6158] hover:text-[#252925]"
              }`}
            >
              {v === "near" ? (timetable ? "Next hours" : "Now & next") : "Whole day"}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-[#A5CEB9] bg-[#E3EFE8] px-3 py-2 text-sm font-medium text-[#134D32]"
        >
          {notice}
        </p>
      )}

      {data.chargers.length === 0 && <EmptyState>No chargers at this station.</EmptyState>}

      {timetable && data.chargers.length > 0 && <Timetable data={data} view={view} />}
      <div className={timetable ? "grid min-w-0 gap-2 sm:grid-cols-2" : "grid min-w-0 gap-4"}>
        {data.chargers.map((c) => (
          <div
            key={c.id}
            data-testid={`charger-${c.code}`}
            className="min-w-0 overflow-hidden rounded-2xl border border-warm-border"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warm-border bg-limestone px-3.5 py-3 sm:px-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold text-pine">Bay {c.code}</span>
                  <StatusChip status={c.status} />
                </p>
                <p className="truncate text-xs text-[#5C6158] tabular-nums">
                  {c.charger_type} {quantity(c.power_kw)} kW · {c.connector}
                </p>
                {c.supported_brands?.length ? (
                  <p className="text-xs text-muted-foreground">
                    2W support · {c.supported_brands.join(", ")}
                  </p>
                ) : null}
                {c.bay_release_required && (
                  <div className="mt-2 space-y-1 text-xs text-amber-900">
                    <p>
                      {c.charging_finished
                        ? "Charging finished · vehicle still occupies this bay"
                        : "Vehicle occupies bay · no active charging"}
                    </p>
                    <p>
                      {c.overstay_minutes > 0
                        ? `${c.overstay_minutes} min past reserved departure`
                        : "Awaiting unplug and bay release"}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTarget(c);
                        setReleasing(true);
                        setError(undefined);
                      }}
                    >
                      Confirm bay is clear
                    </Button>
                  </div>
                )}
              </div>
              <Button
                size="sm"
                variant={c.status === "faulty" ? "outline" : "destructive"}
                className={
                  c.status === "faulty"
                    ? "border-[#1B6B46] text-[#134D32] hover:bg-[#E3EFE8]/70"
                    : ""
                }
                aria-label={`${c.status === "faulty" ? "Repair" : "Report fault on"} ${c.code}`}
                onClick={() => {
                  setError(undefined);
                  setNotice(undefined);
                  setReleasing(false);
                  setTarget(c);
                }}
              >
                {c.status === "faulty" ? (
                  <Wrench className="size-3.5" aria-hidden />
                ) : (
                  <AlertTriangle className="size-3.5" aria-hidden />
                )}
                <span>{c.status === "faulty" ? "Repair" : "Report fault"}</span>
              </Button>
            </div>
            {!timetable && (
              <details open>
                <summary className="cursor-pointer px-3.5 pt-2 pb-1 text-sm font-semibold text-pine sm:px-4">
                  Bay {c.code} schedule
                </summary>
                <BaySchedule charger={c} data={data} view={view} />
              </details>
            )}
          </div>
        ))}
      </div>

      <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {releasing
                ? `Release bay ${target?.code}?`
                : repairing
                  ? `Mark ${target?.code} repaired?`
                  : `Report a fault on ${target?.code}?`}
            </DialogTitle>
            <DialogDescription>
              {releasing
                ? "Confirm that the vehicle has been unplugged and moved, and the physical bay is clear. This enables the next driver to use it."
                : repairing
                  ? "The charger can be booked and used again."
                  : "Any session on it stops. Upcoming bookings move to another charger, or are cancelled and refunded."}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="rounded-lg bg-[#FCECEB] px-3 py-2 text-sm text-[#A62B21]">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>
              Back
            </Button>
            <Button
              variant={repairing ? "default" : "destructive-solid"}
              loading={busy}
              disabled={busy}
              onClick={confirm}
            >
              {releasing
                ? "Vehicle has left · release bay"
                : repairing
                  ? "Confirm repair"
                  : "Confirm fault"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
