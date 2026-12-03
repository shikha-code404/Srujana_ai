"use client";

import { useState } from "react";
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
  const from = Math.max(Math.floor((now - 2 * HOUR) / HOUR) * HOUR - HOUR / 2, dayStart);
  return { from, to: Math.min(from + 8 * HOUR, end) };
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
  const step = (view === "day" ? 6 : 2) * HOUR;
  const offset = 5.5 * HOUR;
  const found: number[] = [];
  for (let t = Math.ceil((span.from + offset) / step) * step - offset; t < span.to; t += step) {
    found.push(t);
  }
  return found;
}

/** On narrow screens the bars are too small for names, so the bookings are also listed. */
function UpcomingBookings({ charger, now }: { charger: BoardCharger; now: number }) {
  const upcoming = charger.reservations.filter(
    (r) => r.status !== "completed" && Date.parse(r.end) > now,
  );
  if (upcoming.length === 0) return null;
  return (
    <p aria-hidden className="mt-1 text-xs md:hidden">
      {upcoming.map((r) => `${formatTime(r.start)} ${r.driver_name}`).join(" · ")}
    </p>
  );
}

function Timeline({ charger, span, view, now }: TimelineProps) {
  const nowAt = place(span, now, span.to);
  return (
    <div className="relative h-14 overflow-hidden rounded-lg border bg-white">
      {ticks(span, view).map((t) => (
        <span
          key={t}
          aria-hidden
          className="absolute inset-y-0 w-px bg-border"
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
                className="@container absolute top-1.5 h-5 overflow-hidden rounded border border-mint-deep bg-mint text-[11px] leading-[18px] text-mint-ink"
                style={at}
              >
                <span className="hidden truncate px-1 @[2.25rem]:block">{r.driver_name}</span>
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
                  className="@container absolute bottom-1.5 h-5 min-w-0.5 overflow-hidden rounded bg-foreground text-[11px] leading-5 text-background"
                  style={done}
                >
                  {s.walk_in && <span className="hidden px-1 @[3.5rem]:block">walk-in</span>}
                </span>
              )}
              {planned && (
                <span
                  title={label}
                  className="absolute bottom-1.5 h-5 rounded border border-dashed border-foreground bg-foreground/20"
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
          className="absolute inset-y-0 w-0.5 bg-danger"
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
    <section className="grid gap-3 rounded-xl border p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg">Chargers today</h2>
          <p className="text-xs text-muted-foreground">
            {connected ? "● Live" : "○ Reconnecting…"} · updated {formatTime(data.now)}
          </p>
        </div>
        <div
          role="group"
          aria-label="Timeline range"
          className="flex gap-1 rounded-xl bg-muted p-1"
        >
          {(["near", "day"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`min-h-9 rounded-lg px-3 text-sm ${view === v ? "bg-mint text-mint-ink" : ""}`}
            >
              {v === "near" ? "Next hours" : "Whole day"}
            </button>
          ))}
        </div>
      </div>
      <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded border border-mint-deep bg-mint" /> Booking
        </li>
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded bg-foreground" /> Session
        </li>
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded border border-dashed border-foreground bg-foreground/20" />{" "}
          Expected to finish
        </li>
        <li className="flex items-center gap-1">
          <span className="h-3 w-0.5 bg-danger" /> Now
        </li>
      </ul>
      {notice && (
        <p role="status" className="rounded-lg bg-mint p-2 text-sm text-mint-ink">
          {notice}
        </p>
      )}
      {data.chargers.length === 0 && <EmptyState>No chargers at this station.</EmptyState>}
      <div className="grid gap-1 md:grid-cols-[17rem_1fr] md:gap-x-3">
        <span className="hidden md:block" />
        <div aria-hidden className="relative h-4 text-[11px] text-muted-foreground">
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
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-2">
                  <span className="font-heading font-bold">{c.code}</span>
                  <StatusChip status={c.status} />
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.charger_type} {c.power_kw} kW · {c.connector}
                </p>
              </div>
              <Button
                variant="outline"
                className={`h-9 shrink-0 ${c.status === "faulty" ? "" : "text-danger"}`}
                aria-label={`${c.status === "faulty" ? "Repair" : "Report fault on"} ${c.code}`}
                onClick={() => {
                  setError(undefined);
                  setNotice(undefined);
                  setTarget(c);
                }}
              >
                {c.status === "faulty" ? "Repair" : "Report fault"}
              </Button>
            </div>
            <div className="md:mt-2">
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
              {repairing ? `Mark ${target?.code} repaired?` : `Report a fault on ${target?.code}?`}
            </DialogTitle>
            <DialogDescription>
              {repairing
                ? "The charger can be booked and used again."
                : "Any session on it stops. Upcoming bookings move to another charger, or are cancelled and refunded."}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" className="h-10" onClick={() => setTarget(null)}>
              Back
            </Button>
            <Button className="h-10" disabled={busy} onClick={confirm}>
              {repairing ? "Confirm repair" : "Confirm fault"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
