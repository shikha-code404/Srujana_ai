import type { Rules } from "@/lib/api";

const MINUTE = 60_000;
// A little slack so a slot does not fall out of the window while the form is being sent.
const SUBMIT_MARGIN_MINUTES = 1;

/** Bookable slot start times (epoch ms) at the server's current time. */
export function slotStarts(rules: Rules, now: number): number[] {
  const step = rules.slot_alignment_minutes * MINUTE;
  const earliest = now + (rules.min_lead_minutes + SUBMIT_MARGIN_MINUTES) * MINUTE;
  const latest = now + rules.max_lead_minutes * MINUTE;
  const slots: number[] = [];
  for (let t = Math.ceil(earliest / step) * step; t <= latest; t += step) slots.push(t);
  return slots;
}
