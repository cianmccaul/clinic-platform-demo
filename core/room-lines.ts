/**
 * Room-rental therapists' statement lines, filled in from the diary (24 Nov 2026). Owners check and edit them before
 * sending. A tenant books a treatment room by the hour; consecutive hours on a day are one session. A session of more
 * than 5 hours is a full day; 5 hours or less is the half-day rate. Tenants with no day rates pay by the hour (the
 * Sunday rate on Sundays). Cancelled bookings don't count. Labels read "November 3rd Full Day Rate (9 - 3PM)",
 * "November 18th (5-6PM)".
 * (Production also fills lines from a tenant's own diary, with a monthly minimum; Northbank's tenants all book rooms.)
 * Pure; tested in tests/core/rent-statement.test.ts.
 */
import type { TherapistRules } from "./rent-rules.ts";
import type { Line } from "./rent-statement.ts";

/** A pre-filled line: `key` ties it to what it came from in the diary, so an owner's edit can stick to it. */
export type AutoLine = Line & { key: string; source: "cliniko"; kind: "day" | "hourly" };
export type Slot = { id?: string; startsAt: string; endsAt: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PARTS = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function irish(iso: string) {
  const p = PARTS.formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, h: Number(g("hour")), m: Number(g("minute")) };
}
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
/** "November 13th" */
export const dayLabel = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${ordinal(Number(day.slice(8, 10)))}`;
const clock = (iso: string, suffix: boolean) => {
  const { h, m } = irish(iso);
  const h12 = h % 12 || 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${suffix ? (h < 12 ? "AM" : "PM") : ""}`;
};
/** "9 - 3PM" (day rates) or "5-6PM" (hourly), as the statements write them. */
const range = (start: string, end: string, spaced: boolean) => `${clock(start, false)}${spaced ? " - " : "-"}${clock(end, true)}`;

const euros = (v: number | undefined) => (v != null && Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0);
const hoursOf = (ms: number) => ms / 3_600_000;
const isSunday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() === 0;
/** 5 hours or less is the half-day rate (24 Nov 2026). */
export const isFullDay = (hours: number) => hours > 5;

/** A booking or appointment that counts: not cancelled, deleted or archived, starting on an Irish day in the period. */
export function countsInPeriod(a: { cancelled_at?: string | null; deleted_at?: string | null; archived_at?: string | null; starts_at?: string | null }, fromDay: string, toDay: string) {
  if (a.cancelled_at || a.deleted_at || a.archived_at || !a.starts_at) return false;
  const day = irish(a.starts_at).day;
  return day >= fromDay && day <= toDay;
}

/** Consecutive bookings (each ends when the next starts) on the same Irish day become one session. */
export function sessions(slots: Slot[]) {
  const sorted = [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const out: { day: string; startsAt: string; endsAt: string; ms: number }[] = [];
  for (const s of sorted) {
    const day = irish(s.startsAt).day;
    const last = out.at(-1);
    if (last && last.day === day && Date.parse(s.startsAt) <= Date.parse(last.endsAt)) {
      if (Date.parse(s.endsAt) > Date.parse(last.endsAt)) last.endsAt = s.endsAt;
    } else out.push({ day, startsAt: s.startsAt, endsAt: s.endsAt, ms: 0 });
  }
  for (const o of out) o.ms = Date.parse(o.endsAt) - Date.parse(o.startsAt);
  return out;
}

/** Lines from room bookings: a day rate per session, or hours x the hourly rate. */
export function roomBookingLines(slots: Slot[], r: TherapistRules): AutoLine[] {
  const full = euros(r.roomFullDay);
  const half = euros(r.roomHalfDay);
  return sessions(slots).map((s) => {
    const hours = hoursOf(s.ms);
    if (full || half) {
      const isFull = isFullDay(hours) || !half;
      return { key: `room:${s.startsAt}`, source: "cliniko", kind: "day", label: `${dayLabel(s.day)} ${isFull ? "Full" : "Half"} Day Rate (${range(s.startsAt, s.endsAt, true)})`, amountMinor: isFull ? full : half };
    }
    const rate = isSunday(s.day) ? euros(r.roomHourlySunday) || euros(r.roomHourly) : euros(r.roomHourly);
    return { key: `room:${s.startsAt}`, source: "cliniko", kind: "hourly", label: `${dayLabel(s.day)} (${range(s.startsAt, s.endsAt, false)})`, amountMinor: Math.round(rate * hours) };
  });
}

/** Every pre-filled line for a room-rental tenant this period. */
export const roomLines = (r: TherapistRules, bookings: Slot[]): AutoLine[] => roomBookingLines(bookings, r);

/**
 * Pre-filled lines with an owner's edits laid over them: an edited auto line (same key) replaces it,
 * a removed one stays off, and lines typed by hand are kept as they are, whatever Recalculate brings.
 */
export function mergeLines(auto: AutoLine[], saved: (Line & { key?: string })[], removed: string[] = []): (Line & { key?: string; source?: "cliniko"; edited?: boolean })[] {
  const byKey = new Map(saved.filter((l) => l.key).map((l) => [l.key!, l]));
  const kept = auto
    .filter((a) => !removed.includes(a.key))
    .map((a) => {
      const e = byKey.get(a.key);
      return e ? { label: e.label, amountMinor: e.amountMinor, key: a.key, source: a.source, edited: e.label !== a.label || e.amountMinor !== a.amountMinor } : a;
    });
  return [...kept, ...saved.filter((l) => !l.key)];
}

/** What to store: auto lines only where the owner changed them, and everything typed by hand. */
export function linesToSave(auto: AutoLine[], lines: (Line & { key?: string })[]) {
  const byKey = new Map(auto.map((a) => [a.key, a]));
  const saved = lines.filter((l) => {
    if (!l.key) return true;
    const a = byKey.get(l.key);
    return !a || a.label !== l.label || a.amountMinor !== l.amountMinor;
  }).filter((l) => !l.key || byKey.has(l.key));
  const present = new Set(lines.map((l) => l.key).filter(Boolean));
  return { itemised: saved, removedAuto: auto.map((a) => a.key).filter((k) => !present.has(k)) };
}
