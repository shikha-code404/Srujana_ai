"use client";

import { useState } from "react";
import { AlertTriangle, Wrench } from "lucide-react";
import { EmptyState } from "@/components/States";
import StatusChip from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, unwrap, type BoardCharger, type Dashboard } from "@/lib/api";
import { formatRange, formatTime, words } from "@/lib/format";

const HOUR = 3_600_000;
type View = "near" | "day";
type Span = { from: number; to: number };

function timeSpan(data: Dashboard, view: View): Span {
  const now = Date.parse(data.now);
  const dayStart = Date.parse(data.day_start);
  const end = Math.max(Date.parse(data.day_end), now + 3 * HOUR);
  if (view === "day") return { from: dayStart, to: Date.parse(data.day_end) };
  const from = Math.max(dayStart + Math.floor((now - dayStart) / HOUR) * HOUR - HOUR / 2, dayStart);
  return { from, to: Math.min(from + 4 * HOUR, end) };
}

/** Position of an interval inside the window, or null if it is outside. */
function place(span: Span, start: number, end: number) {
  const a = Math.max(start, span.from);
  const b = Math.min(end, span.to);
  if (b <= a) return null;
  const size = span.to - span.from;
  return { left: `${((a - span.from) / size) * 100}%`, width: `${((b - a) / size) * 100}%` };
}

// Whole IST hours fall on the half hour in UTC.
function ticks(span: Span, view: View): number[] {
  const step = (view === "day" ? 6 : 1) * HOUR;
  const offset = 5.5 * HOUR;
  const found: number[] = [];
  for (let t = Math.ceil((span.from + offset) / step) * step - offset; t < span.to; t += step) {
    found.push(t);
  }
  return found;
}

/** On narrow screens the bars are compact, so upcoming bookings are shown as clear cards. */
function UpcomingBookings({ charger, now }: { charger: BoardCharger; now: number }) {
  const upcoming = charger.reservations.filter(
    (r) => r.status !== "completed" && Date.parse(r.end) > now,
  );
  if (upcoming.length === 0) return null;
  return (
    <div className="mt-2 grid gap-1.5">
      {upcoming.map((r, i) => (
        <div
          key={r.id}
          className={
            (i > 0 ? "md:hidden " : "") +
            "flex items-center justify-between gap-2 rounded-lg border border-[#A5CEB9] bg-[#E3EFE8]/75 px-2.5 py-1.5 text-xs"
          }
        >
          <span className="truncate font-semibold text-[#252925]">
            {Date.parse(r.start) <= now ? "Now" : "Upcoming"} · {r.driver_name}
          </span>
          <span className="shrink-0 font-medium text-[#134D32] tabular-nums">
            {formatRange(r.start, r.end)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Timeline({ charger, span, view, now }: TimelineProps) {
  const nowAt = place(span, now, span.to);
  return (
    <div className="relative h-14 overflow-hidden rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/65">
      {ticks(span, view).map((t) => (
        <span
          key={t}
          aria-hidden
          className="absolute inset-y-0 w-px bg-[#D8D0C0]"
          style={{ left: place(span, t, span.to)?.left }}
        />
      ))}
      <ul aria-label={`Bookings for ${charger.code}`}>
        {charger.reservations.map((r) => {
          const at = place(span, Date.parse(r.start), Date.parse(r.end));
          const label = `Booking ${formatRange(r.start, r.end)}, ${r.driver_name}, ${words(r.status)}`;
          return (
            at && (
              <li
                key={r.id}
                title={label}
                aria-label={label}
                data-testid="booking-bar"
                className="@container absolute top-1.5 h-5 overflow-hidden rounded-[4px] border border-[#1B6B46] bg-[#E3EFE8] text-[11px] leading-[18px] font-medium text-[#134D32] tabular-nums"
                style={at}
              >
                <span className="hidden truncate px-1.5 @[2.25rem]:block">{r.driver_name}</span>
              </li>
            )
          );
        })}
      </ul>
      <ul aria-label={`Charging sessions for ${charger.code}`}>
        {charger.sessions.map((s) => {
          const start = Date.parse(s.start);
          const end = Date.parse(s.end);
          const done = place(span, start, s.open ? Math.min(now, end) : end);
          const planned = s.open ? place(span, Math.max(now, start), end) : null;
          const kind = s.walk_in ? "Walk-in" : "Session";
          const label = `${kind} ${formatRange(s.start, s.end)}${s.open ? ", charging now" : ""}`;
          return (
            <li key={s.id} aria-label={label}>
              {done && (
                <span
                  title={label}
                  className="@container absolute bottom-1.5 h-5 min-w-0.5 overflow-hidden rounded-[4px] bg-[#1E2C26] text-[11px] leading-5 font-medium text-[#FAF7EE]"
                  style={done}
                >
                  {s.walk_in && <span className="hidden px-1.5 @[3.5rem]:block">walk-in</span>}
                </span>
              )}
              {planned && (
                <span
                  title={label}
                  className="absolute bottom-1.5 h-5 rounded-[4px] border border-dashed border-[#1E2C26] bg-[#1E2C26]/15"
                  style={planned}
                />
              )}
            </li>
          );
        })}
      </ul>
      {nowAt && now < span.to && (
        <span
          aria-hidden
          className="absolute inset-y-0 z-10 w-0.5 bg-[#A62B21]"
          style={{ left: nowAt.left }}
        />
      )}
    </div>
  );
}
type TimelineProps = { charger: BoardCharger; span: Span; view: View; now: number };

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
  const [target, setTarget] = useState<BoardCharger | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const span = timeSpan(data, view);
  const now = Date.parse(data.now);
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
          <h2 className="font-serif text-3xl font-normal text-pine">Chargers today</h2>
          <p className="text-xs text-[#5C6158] tabular-nums">
            {connected ? "● Live" : "○ Reconnecting…"} · updated {formatTime(data.now)} IST
          </p>
        </div>
        <div
          role="group"
          aria-label="Timeline range"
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
              {v === "near" ? "Next hours" : "Whole day"}
            </button>
          ))}
        </div>
      </div>

      <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#5C6158]">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-[3px] border border-[#1B6B46] bg-[#E3EFE8]" /> Booking
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-[3px] bg-[#1E2C26]" /> Session
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-[3px] border border-dashed border-[#1E2C26] bg-[#1E2C26]/15" />{" "}
          Expected to finish
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3.5 w-0.5 bg-[#A62B21]" /> Now (IST)
        </li>
      </ul>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-[#A5CEB9] bg-[#E3EFE8] px-3 py-2 text-sm font-medium text-[#134D32]"
        >
          {notice}
        </p>
      )}

      {data.chargers.length === 0 && <EmptyState>No chargers at this station.</EmptyState>}

      <div className="grid gap-2 md:grid-cols-[18rem_1fr] md:gap-x-4">
        <span className="hidden md:block" />
        <div
          aria-hidden
          className="relative h-4 text-[11px] font-medium text-[#5C6158] tabular-nums"
        >
          {ticks(span, view).map((t) => (
            <span
              key={t}
              className="absolute whitespace-nowrap"
              style={{ left: place(span, t, span.to)?.left }}
            >
              {formatTime(t).replace(":00", "")}
            </span>
          ))}
        </div>
        {data.chargers.map((c) => (
          <div key={c.id} data-testid={`charger-${c.code}`} className="contents">
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#D8D0C0] bg-[#F4F0E7]/60 px-3 py-2 md:mt-1 md:border-0 md:bg-transparent md:px-0 md:py-0">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-base font-bold text-[#252925]">{c.code}</span>
                  <StatusChip status={c.status} />
                </p>
                <p className="truncate text-xs text-[#5C6158] tabular-nums">
                  {c.charger_type} {c.power_kw} kW · {c.connector}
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
            <div className="md:mt-1">
              <Timeline charger={c} span={span} view={view} now={now} />
              <UpcomingBookings charger={c} now={now} />
            </div>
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
