/**
 * Monthly rent statements (24 Nov 2026): the clinic's old rent tool's calculation, ported exactly into the dashboard,
 * fed from the diary's invoices (core/rent-rules.ts) instead of a spreadsheet export.
 *
 * - Capacity models (variable_capacity, hybrid_complex): capacity = round(patients / max x 100);
 *   the weekday rate comes from the tier (tierIndexFor, shared with the stats page).
 *   fixed_percentage uses weekdayPct.
 * - Saturday / Sunday: hybrid uses hybridSatPct / hybridSunPct and bank holidays hybridBHPct
 *   (Irish bank holidays plus hybridBHDates); the others use saturdayPct / sundayPct, and a
 *   bank holiday counts as the day of the week it falls on.
 * - Each share = roundCents(billed x rate); gross = roundCents(sum of shares).
 * - fixed_amount: gross = fixedMonthlyRent, no cap, no retainer. room_rental: the same, its itemised
 *   lines filled in from Cliniko (core/room-lines.ts).
 * - Revenue models: rent = max(min(gross, rentCap), minRetainer); a cap of 0 means no cap.
 * - Machine fee (after cap and retainer): per_session = (shockwave + laser) x fee; fixed_monthly = the fee.
 * - Total = rent + machine + itemised lines + manual adjustments.
 * - "Patients seen" override: changes capacity and tier only, never the billed amounts.
 *
 * Money in the rules is in euros; everything this returns is in cents.
 * Pure, no I/O; tested in tests/core/rent-statement.test.ts (golden statements, made up for the demo, to the cent).
 */
import { irishBankHolidays } from "./tasks.ts";
import { capacityPct, rentModelOf, tierIndexFor, tiersOf, type DayKind, type RentModelName, type TherapistRules, type Tier } from "./rent-rules.ts";

export type Line = { label: string; amountMinor: number };
export type Billed = Record<DayKind, number>; // cents

/** The old tool's roundCents, on euros. */
const rc = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const toMinor = (euros: number) => Math.round(euros * 100);

/** Short names for the rent models, on the page and in the month bundle's summary. */
export const MODEL_NAME: Record<RentModelName, string> = {
  variable_capacity: "Capacity tiers",
  hybrid_complex: "Hybrid",
  fixed_percentage: "Fixed %",
  fixed_amount: "Fixed amount",
  room_rental: "Room rental",
};

/** Models with no revenue share: a fixed amount and/or itemised lines (room rental's are filled in from Cliniko). */
export const isFixedModel = (m: RentModelName) => m === "fixed_amount" || m === "room_rental";
export const isCapacityModel = (m: RentModelName) => m === "variable_capacity" || m === "hybrid_complex";

const holidays = new Map<number, Set<string>>();
const isIrishBankHoliday = (day: string) => {
  const y = Number(day.slice(0, 4));
  if (!holidays.has(y)) holidays.set(y, irishBankHolidays(y));
  return holidays.get(y)!.has(day);
};
export const extraBankHolidays = (r: Pick<TherapistRules, "hybridBHDates">) =>
  String(r.hybridBHDates ?? "").split(",").map((s) => s.trim()).filter((s) => /^\d{4}-\d\d-\d\d$/.test(s));

/** Billed per day (cents) split the way this therapist's rent model reads days. */
export function splitBilled(byDate: Record<string, { billedMinor: number }>, rules: TherapistRules): { billed: Billed; bankHolidays: string[] } {
  const hybrid = rentModelOf(rules) === "hybrid_complex";
  const extra = new Set(extraBankHolidays(rules));
  const billed: Billed = { weekday: 0, saturday: 0, sunday: 0, bankHoliday: 0 };
  const bankHolidays: string[] = [];
  for (const [day, v] of Object.entries(byDate).sort()) {
    if (!v.billedMinor) continue;
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (hybrid && (isIrishBankHoliday(day) || extra.has(day))) {
      billed.bankHoliday += v.billedMinor;
      bankHolidays.push(day);
    } else if (wd === 6) billed.saturday += v.billedMinor;
    else if (wd === 0) billed.sunday += v.billedMinor;
    else billed.weekday += v.billedMinor;
  }
  return { billed, bankHolidays };
}

export type RentInput = {
  rules: TherapistRules;
  /** Sessions counted from Cliniko. */
  sessions: number;
  /** "Patients seen" typed in instead (capacity and tier only). */
  patientsOverride?: number | null;
  billed: Billed;
  shockwave: number;
  laser: number;
  itemised?: Line[];
  adjustments?: Line[];
};

export type RevenueLine = { kind: DayKind; billedMinor: number; pct: number; shareMinor: number };

export type RentResult = {
  rentModel: RentModelName;
  capacityModel: boolean;
  /** A capacity model with a max set: the statement shows capacity and the tier table. */
  hasCapacity: boolean;
  patients: number;
  maxPatients: number;
  capacityPct: number | null;
  tiers: Tier[];
  tierIndex: number | null;
  weekdayPct: number;
  lines: RevenueLine[];
  grossMinor: number;
  rentCapMinor: number;
  minRetainerMinor: number;
  capApplied: boolean;
  retainerApplied: boolean;
  rentMinor: number;
  machineMinor: number;
  machineRuleText: string;
  shockwave: number;
  laser: number;
  itemised: Line[];
  itemisedMinor: number;
  adjustments: Line[];
  adjustmentsMinor: number;
  totalMinor: number;
};

const num = (v: unknown, fallback = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : fallback);
/** "€10", "€12.5": the statement prints the rule's number as typed. */
const ruleEuro = (n: number) => `€${n}`;

export function calcRent(i: RentInput): RentResult {
  const r = i.rules;
  const model = rentModelOf(r);
  const capModel = isCapacityModel(model);
  const fixed = isFixedModel(model);
  const hybrid = model === "hybrid_complex";
  const patients = Number.isFinite(i.patientsOverride) && i.patientsOverride! >= 0 ? Math.round(i.patientsOverride!) : i.sessions;
  const maxPatients = Math.max(0, Math.round(num(r.maxPatients)));
  const tiers = tiersOf(r);

  let weekdayPct = num(r.weekdayPct);
  let capacity: number | null = null;
  let tierIndex: number | null = null;
  if (capModel) {
    capacity = maxPatients > 0 ? capacityPct(patients, maxPatients) : 0;
    tierIndex = tierIndexFor(capacity, tiers);
    weekdayPct = tiers[tierIndex]?.pct ?? weekdayPct;
  }
  const rate: Record<DayKind, number> = {
    weekday: weekdayPct,
    saturday: hybrid ? num(r.hybridSatPct) : num(r.saturdayPct),
    sunday: hybrid ? num(r.hybridSunPct) : num(r.sundayPct),
    bankHoliday: hybrid ? num(r.hybridBHPct) : 0,
  };

  const lines: RevenueLine[] = [];
  let gross = 0;
  if (fixed) gross = num(r.fixedMonthlyRent);
  else {
    const kinds: DayKind[] = ["weekday", "saturday", "sunday", "bankHoliday"];
    for (const kind of kinds) {
      const billed = i.billed[kind] ?? 0;
      if (billed <= 0) continue;
      const share = rc((billed / 100) * rate[kind]);
      lines.push({ kind, billedMinor: billed, pct: rate[kind], shareMinor: toMinor(share) });
      gross += share;
    }
    gross = rc(gross);
  }

  const cap = num(r.rentCap);
  const retainer = num(r.minRetainer);
  const rent = fixed ? gross : Math.max(Math.min(gross, cap > 0 ? cap : Infinity), retainer > 0 ? retainer : 0);

  const mode = r.machineMode ?? "per_session";
  const fee = num(r.machineFeePerSession, 10);
  const monthly = num(r.machineMonthlyFee);
  const machine = rc(mode === "fixed_monthly" ? monthly : mode === "per_session" ? (i.shockwave + i.laser) * fee : 0);
  const machineRuleText = mode === "none" ? "None" : mode === "fixed_monthly" ? `Fixed ${ruleEuro(monthly)}/mo` : `${ruleEuro(fee)} per session`;

  const itemised = (i.itemised ?? []).filter((l) => l.amountMinor !== 0 || l.label);
  const adjustments = (i.adjustments ?? []).filter((l) => l.amountMinor !== 0 || l.label);
  const itemisedMinor = itemised.reduce((s, l) => s + l.amountMinor, 0);
  const adjustmentsMinor = adjustments.reduce((s, l) => s + l.amountMinor, 0);
  const baseMinor = toMinor(rc(rent + machine));

  return {
    rentModel: model,
    capacityModel: capModel,
    hasCapacity: capModel && maxPatients > 0,
    patients,
    maxPatients,
    capacityPct: capacity,
    tiers,
    tierIndex,
    weekdayPct,
    lines,
    grossMinor: toMinor(gross),
    rentCapMinor: toMinor(cap),
    minRetainerMinor: toMinor(retainer),
    // As the old statements printed them (a cent either side counts).
    capApplied: !fixed && cap > 0 && gross >= cap - 0.01,
    retainerApplied: !fixed && retainer > 0 && gross <= retainer + 0.01,
    rentMinor: toMinor(rent),
    machineMinor: toMinor(machine),
    machineRuleText,
    shockwave: i.shockwave,
    laser: i.laser,
    itemised,
    itemisedMinor,
    adjustments,
    adjustmentsMinor,
    totalMinor: baseMinor + itemisedMinor + adjustmentsMinor,
  };
}

// ---- Dates ----

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"]; // en-GB, as on the statements

/** "2026-11" -> "November 2026": the month the period ends in. */
export const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** "29 Oct 2026" */
export const shortDay = (day: string) => `${Number(day.slice(8, 10))} ${SHORT[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
/** "29/11/2026", as the statements print the date. */
export const slashDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

/** The day a period's statements are prepared: the day after it ends, the 29th (1 March in a February without one). */
export function prepareDay(month: string) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return days >= 29 ? `${month}-29` : new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

/** The period the page opens on: from the day it's prepared (29th), the one just ended; before that, the one before. */
export function defaultStatementMonth(today: string) {
  const month = today.slice(0, 7);
  if (today >= prepareDay(month)) return month;
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
}

/** Is today the day a period's statements are prepared? Returns that period, or null. */
export function periodPreparedOn(today: string): string | null {
  const month = today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
  if (prepareDay(month) === today) return month;
  if (prepareDay(prev) === today) return prev; // 1 March for February
  return null;
}

// ---- Statement words ----

/** Same bank details for every therapist (the statement's payment details block). Not editable data. Demo: made up, not a real account. */
export const BANK = { accountName: "Northbank Physio (demo) Ltd", iban: "IE00 DEMO 0000 0000 0000 00", bic: "DEMOIE00" } as const;

/** "Sarah Byrne_November_2026.pdf": month of the period end. */
export const statementFilename = (name: string, month: string) => `${name.replace(/[\\/:*?"<>|]+/g, " ").trim()}_${monthName(month).replace(" ", "_")}.pdf`;

export function statementEmail(o: { name: string; month: string }) {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  const [mName, year] = monthName(o.month).split(" ");
  return {
    subject: `Your Northbank statement for ${mName} ${year}`,
    text: `Hi ${first},\n\nPlease see your invoice attached for ${mName} ${year}. If you have any questions or anything looks wrong, just let us know.\n\nKind regards,\nThe Northbank Reception Team`,
  };
}

/** Lines typed on a statement: a label and an amount; itemised lines can't be negative. */
export function lineProblem(lines: Line[], kind: "itemised" | "adjustment"): string | null {
  for (const l of lines) {
    if (!l.label.trim()) return `Give every ${kind === "itemised" ? "itemised line" : "adjustment"} a description.`;
    if (!Number.isInteger(l.amountMinor)) return "Amounts should be in euro and cent.";
    if (kind === "itemised" && l.amountMinor < 0) return "Itemised lines can't be negative. Use an adjustment for a credit.";
  }
  return null;
}


/**
 * Statement email addresses (1 Dec 2026): one therapist's statement can go to several people (a practice that
 * rents a room, say: the therapist and their bookkeeper). Stored as one string,
 * "a@x.example, b@y.example"; sent as one email with every address in To.
 */
export const MAX_STATEMENT_EMAILS = 5;
export const emailList = (s: string | null | undefined): string[] =>
  [...new Set((s ?? "").split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
const oneEmail = (e: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(e) && e.length <= 200;
/** Why a statement email list won't do, or null if it's fine. Blank is fine (no email). */
export function emailListProblem(s: string): string | null {
  const list = emailList(s);
  const bad = list.filter((e) => !oneEmail(e));
  if (bad.length) return `${bad.length === 1 ? "This address doesn't" : "These addresses don't"} look right: ${bad.join(", ")}.`;
  if (list.length > MAX_STATEMENT_EMAILS) return `Up to ${MAX_STATEMENT_EMAILS} addresses, please.`;
  return null;
}
/** The tidy stored form: lower case, no duplicates, ", " between them. */
export const emailListText = (s: string | null | undefined) => emailList(s).join(", ");
