/**
 * Each therapist's rent rules, and the capacity and tier rule the rent statements use (production's
 * core/therapist-stats.ts, the parts the statements need). Self-employed therapists pay the clinic rent each month:
 * a share of what they billed (by capacity tier, a fixed %, or a hybrid with weekend and bank holiday rates), a fixed
 * amount, or room rental by the day or hour.
 *
 * - Capacity = sessions ÷ the therapist's max patients, rounded to a whole % (75.6% → 76%, 50.5% → 51%).
 * - Tiers are whole-number ranges, both ends included: the first tier with min ≤ capacity ≤ max; above every tier (or in
 *   a gap), the last one.
 * - Periods run from the 29th to the 28th, named after the month they end in.
 *
 * The demo's tiers and rates are invented for Northbank Physio. Pure, no I/O; tested in tests/core/rent-statement.test.ts.
 */
import { irishBankHolidays } from "./tasks.ts";

export type Tier = { min: number; max: number; pct: number }; // min/max whole % of capacity (both included), pct as a fraction (0.45 = 45%)
/** How a therapist pays rent. */
export type RentModelName = "variable_capacity" | "fixed_percentage" | "hybrid_complex" | "fixed_amount" | "room_rental";
export const RENT_MODELS: RentModelName[] = ["variable_capacity", "hybrid_complex", "fixed_percentage", "fixed_amount", "room_rental"];
export type MachineMode = "per_session" | "fixed_monthly" | "none";
export type TherapistRules = {
  /** Most sessions a month they could see; null if not worked out yet. */
  maxPatients: number | null;
  /** Their own tiers; empty means the clinic's default tiers. */
  tiers: Tier[];
  // ---- Rent (percentages as fractions, money in euros) ----
  rentModel?: RentModelName;
  weekdayPct?: number;
  saturdayPct?: number;
  sundayPct?: number;
  hybridSatPct?: number;
  hybridSunPct?: number;
  hybridBHPct?: number;
  /** Extra bank holiday dates for hybrid rent, "2026-12-24, 2026-12-31". */
  hybridBHDates?: string;
  /** 0 = no cap. */
  rentCap?: number;
  minRetainer?: number;
  machineMode?: MachineMode;
  machineFeePerSession?: number;
  machineMonthlyFee?: number;
  fixedMonthlyRent?: number;
  // ---- Room rental (money in euros) ----
  /** Full day (more than 5 hours). */
  roomFullDay?: number;
  /** Half day: 5 hours or less. */
  roomHalfDay?: number;
  /** Hourly, weekdays (and Saturdays). */
  roomHourly?: number;
  /** Hourly on Sundays; blank means the weekday rate. */
  roomHourlySunday?: number;
  /** Where their monthly statement goes ("a@x.example, b@y.example"). */
  statementEmail?: string;
  /** No monthly statement (not working at the moment, or pays a flat direct debit). */
  noStatement?: boolean;
  /** Their name, for a therapist with no diary of their own here (a room-rental tenant). */
  name?: string;
  updatedAt?: string;
  updatedBy?: string;
};

/** Northbank's default tiers (invented for the demo), as whole-number ranges. */
export const DEFAULT_TIERS: Tier[] = [
  { min: 0, max: 45, pct: 0.5 },
  { min: 46, max: 65, pct: 0.46 },
  { min: 66, max: 80, pct: 0.43 },
  { min: 81, max: 100, pct: 0.4 },
];

export const rentModelOf = (r: Pick<TherapistRules, "rentModel">): RentModelName => r.rentModel ?? "variable_capacity";
export const usesCapacity = (r: Pick<TherapistRules, "rentModel">) => {
  const m = rentModelOf(r);
  return m === "variable_capacity" || m === "hybrid_complex";
};
export const tiersOf = (r: Pick<TherapistRules, "tiers">) => (r.tiers?.length ? [...r.tiers].sort((a, b) => a.min - b.min) : DEFAULT_TIERS);

export type DayKind = "weekday" | "saturday" | "sunday" | "bankHoliday";
export const DAY_KINDS: DayKind[] = ["weekday", "saturday", "sunday", "bankHoliday"];

const holidayCache = new Map<number, Set<string>>();
export function dayKind(day: string): DayKind {
  const y = Number(day.slice(0, 4));
  if (!holidayCache.has(y)) holidayCache.set(y, irishBankHolidays(y));
  if (holidayCache.get(y)!.has(day)) return "bankHoliday";
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
  return wd === 6 ? "saturday" : wd === 0 ? "sunday" : "weekday";
}

/** One therapist's month, from the diary's invoices: sessions, billed per day, machine sessions. */
export type TherapistMonth = {
  practitionerId: string;
  sessions: number;
  /** EUR 0 invoices: not sessions, shown so owners can check them. */
  zeroInvoices: number;
  billedMinor: number;
  byDay: Record<DayKind, { sessions: number; billedMinor: number }>;
  /** Billed per day, so rent can classify days its own way (bank holidays only for hybrid). */
  byDate: Record<string, { sessions: number; billedMinor: number }>;
  shockwave: number;
  laser: number;
};

export const emptyMonth = (practitionerId: string): TherapistMonth => ({
  practitionerId,
  sessions: 0,
  zeroInvoices: 0,
  billedMinor: 0,
  byDay: { weekday: { sessions: 0, billedMinor: 0 }, saturday: { sessions: 0, billedMinor: 0 }, sunday: { sessions: 0, billedMinor: 0 }, bankHoliday: { sessions: 0, billedMinor: 0 } },
  byDate: {},
  shockwave: 0,
  laser: 0,
});

/** Add one invoice to a therapist's month. */
export function addSession(m: TherapistMonth, day: string, billedMinor: number, items: { shockwave?: boolean; laser?: boolean } = {}) {
  if (billedMinor === 0) {
    m.zeroInvoices++;
    return;
  }
  const k = dayKind(day);
  m.sessions++;
  m.billedMinor += billedMinor;
  m.byDay[k].sessions++;
  m.byDay[k].billedMinor += billedMinor;
  const d = (m.byDate[day] ??= { sessions: 0, billedMinor: 0 });
  d.sessions++;
  d.billedMinor += billedMinor;
  if (items.shockwave) m.shockwave++;
  if (items.laser) m.laser++;
}

/** Capacity as a whole % (75.6 → 76, 50.5 → 51). */
export const capacityPct = (sessions: number, maxPatients: number) => Math.round((sessions / maxPatients) * 100);

/** Which tier a whole capacity % is in: the first with min ≤ pct ≤ max; above every tier (or in a gap), the last. `tiers` sorted (tiersOf). */
export function tierIndexFor(pct: number, tiers: Tier[]) {
  const i = tiers.findIndex((t) => t.min <= pct && pct <= t.max);
  return i >= 0 ? i : Math.max(0, tiers.length - 1);
}

/** A period's days: the 29th of the month before to the 28th ("2026-11" → 29 Oct – 28 Nov). */
export function periodRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
  const prevDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  // February without a 29th: the March period starts on 1 March.
  return { fromDay: prevDays >= 29 ? `${prev}-29` : `${month}-01`, toDay: `${month}-28` };
}

/** The period a day falls in: from the 29th on, it's next month's. */
export function periodMonthFor(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return d >= 29 ? new Date(Date.UTC(y, m, 15)).toISOString().slice(0, 7) : day.slice(0, 7);
}
