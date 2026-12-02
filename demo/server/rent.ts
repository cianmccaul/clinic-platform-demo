/**
 * Rent statements in the demo (production's lib/rent-statements.ts): each self-employed therapist's monthly statement,
 * worked out by the real calculation (core/rent-statement.ts) from made-up invoices for the period, with Edit, Preview,
 * Download (a real PDF, lib/rent-pdf.ts) and Send. Sending puts the email in the demo Inbox instead of sending it, then
 * freezes the statement exactly as production does.
 *
 * Every therapist, rule, tier, rate and figure here is invented for Northbank Physio.
 */
import { calcRent, emailList, lineProblem, monthName, prepareDay, splitBilled, statementEmail, statementFilename, type Line } from "@/core/rent-statement";
import { addSession, emptyMonth, periodRange, type TherapistMonth, type TherapistRules } from "@/core/rent-rules";
import { linesToSave, mergeLines, roomLines, type AutoLine, type Slot } from "@/core/room-lines";
import type { StatementView } from "@/lib/rent-pdf";
import { addDays, dublinDay } from "@/core/policy";
import { PRACTITIONERS, practitionerName } from "./clinic";
import { dublinTime } from "./diary";
import { rng } from "./seed";

export type KeyedLine = Line & { key?: string };
export type StatementEdit = {
  itemised: KeyedLine[];
  removedAuto?: string[];
  adjustments: Line[];
  patientsOverride: number | null;
  overrideReason: string;
  invoiceDay: string | null;
  updatedAt?: string;
  updatedBy?: string;
};
export type SendLog = { at: string; by: string; to: string; totalMinor: number; outboxId: string | null };
export type SentRecord = { view: StatementView; filename: string; sends: SendLog[] };
export type UninvoicedAppt = { id: string; day: string; initials: string; type: string; priceMinor: number | null };

/** What the demo keeps: owners' edits and sent statements, per period and therapist. */
export type RentStore = { edits: Record<string, StatementEdit>; sent: Record<string, SentRecord> };

export type StatementRow = {
  key: string;
  name: string;
  practitionerId: string | null;
  rules: TherapistRules;
  noStatement: boolean;
  email: string | null;
  sessions: number;
  zeroInvoices: number;
  uninvoiced: UninvoicedAppt[] | null;
  view: StatementView;
  lines: (Line & { key?: string; source?: "cliniko"; edited?: boolean })[];
  autoLines: AutoLine[];
  filename: string;
  edit: StatementEdit | null;
  sent: SentRecord | null;
  changedSinceSent: boolean;
  status: "draft" | "edited" | "sent";
};
export type StatementsReport = { month: string; label: string; fromDay: string; toDay: string; computedAt: string; rows: StatementRow[]; notes: string[]; withoutRules: string[] };

// ---------------------------------------------------------------- the made-up rules

/** Who pays rent, and how. Keys are diary practitioner ids, or "name:<slug>" for room-rental tenants with no diary here. */
export const RENT_RULES: Record<string, TherapistRules> = {
  // Capacity tiers of her own; Saturdays at a fixed rate; a cap and a floor; €8 a machine session.
  "101": {
    maxPatients: 120,
    tiers: [
      { min: 0, max: 55, pct: 0.48 },
      { min: 56, max: 75, pct: 0.44 },
      { min: 76, max: 90, pct: 0.4 },
      { min: 91, max: 100, pct: 0.36 },
    ],
    rentModel: "variable_capacity",
    saturdayPct: 0.38,
    sundayPct: 0.35,
    rentCap: 3200,
    minRetainer: 400,
    machineMode: "per_session",
    machineFeePerSession: 8,
    statementEmail: "sarah@northbank.example",
  },
  // Hybrid: tiers on weekdays, fixed Saturday, Sunday and bank holiday rates; no cap; a fixed machine fee.
  "102": {
    maxPatients: 90,
    tiers: [
      { min: 0, max: 60, pct: 0.46 },
      { min: 61, max: 80, pct: 0.42 },
      { min: 81, max: 100, pct: 0.38 },
    ],
    rentModel: "hybrid_complex",
    hybridSatPct: 0.4,
    hybridSunPct: 0.42,
    hybridBHPct: 0.45,
    hybridBHDates: "2026-12-24, 2026-12-31",
    rentCap: 0,
    minRetainer: 350,
    machineMode: "fixed_monthly",
    machineMonthlyFee: 60,
    statementEmail: "mark@northbank.example, accounts@ryanphysio.example",
  },
  // A fixed share of everything billed, any day; no machine.
  "103": { maxPatients: null, tiers: [], rentModel: "fixed_percentage", weekdayPct: 0.41, saturdayPct: 0.41, sundayPct: 0.41, rentCap: 1800, minRetainer: 0, machineMode: "none", statementEmail: "lucy@northbank.example" },
  // The clinic's default tiers; usually has a couple of visits not invoiced yet.
  "104": { maxPatients: 110, tiers: [], rentModel: "variable_capacity", saturdayPct: 0.38, sundayPct: 0.35, rentCap: 2800, minRetainer: 300, machineMode: "per_session", machineFeePerSession: 8, statementEmail: "tom@northbank.example" },
  // The clinic director: paid by the clinic, so no statement.
  "105": { maxPatients: null, tiers: [], rentModel: "fixed_amount", fixedMonthlyRent: 0, machineMode: "none", noStatement: true },
  // Room rental by the day, from her room bookings.
  "name:fiona-keane": { name: "Fiona Keane – Pilates", maxPatients: null, tiers: [], rentModel: "room_rental", roomFullDay: 90, roomHalfDay: 55, machineMode: "none", statementEmail: "fiona@corepilates.example" },
  // A fixed monthly amount for a room on two evenings a week.
  "name:eoin-brady": { name: "Eoin Brady – Acupuncture", maxPatients: null, tiers: [], rentModel: "fixed_amount", fixedMonthlyRent: 450, machineMode: "none", statementEmail: "eoin@bradyacupuncture.example" },
};

export const rentName = (key: string) => RENT_RULES[key]?.name ?? practitionerName(key);

// ---------------------------------------------------------------- the made-up figures

/** How busy each therapist's month is (sessions a working day, before a little noise), and what their sessions cost. */
const BUSY: Record<string, { perDay: number; fees: number[]; shockwave?: number; laser?: number; saturdays?: number }> = {
  "101": { perDay: 5.6, fees: [70, 70, 70, 80, 95, 55], shockwave: 0.12, saturdays: 4 },
  "102": { perDay: 4.1, fees: [70, 70, 80, 90, 55], laser: 0.08, saturdays: 3 },
  "103": { perDay: 4.6, fees: [70, 75, 100], saturdays: 4 },
  "104": { perDay: 3.4, fees: [70, 70, 80, 95, 45], shockwave: 0.1 },
};
const INITIALS = ["A.M.", "K.D.", "P.O.", "R.F.", "S.C.", "N.B.", "E.H.", "D.K."];
const UNINVOICED_TYPES = ["Physiotherapy - Returning Patient", "Physiotherapy with Shockwave - Returning Patient", "Physiotherapy - New Patient"];

/**
 * One period's invoices, per therapist, up to `today` for the running one. The same every time for the same period
 * (seeded by the month), so the figures don't jump around between visits.
 */
export function monthFigures(month: string, today: string): { months: Map<string, TherapistMonth>; uninvoiced: Map<string, UninvoicedAppt[]>; rooms: Slot[] } {
  const { fromDay, toDay } = periodRange(month);
  const last = toDay < today ? toDay : addDays(today, -1);
  const months = new Map<string, TherapistMonth>();
  const uninvoiced = new Map<string, UninvoicedAppt[]>();
  for (const [id, busy] of Object.entries(BUSY)) {
    const p = PRACTITIONERS.find((x) => x.id === id)!;
    const r = rng(Number(month.replace("-", "")) * 10 + Number(id));
    const m = emptyMonth(id);
    let saturdays = 0;
    for (let day = fromDay; day <= last; day = addDays(day, 1)) {
      const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
      const works = !!p.hours[wd] || (wd === 6 && saturdays < (busy.saturdays ?? 0) && r() < 0.6);
      if (!works) continue;
      if (wd === 6) saturdays++;
      const n = Math.max(0, Math.round(busy.perDay * (wd === 6 ? 0.6 : 1) + (r() - 0.5) * 3));
      for (let i = 0; i < n; i++) {
        const fee = busy.fees[Math.floor(r() * busy.fees.length)];
        addSession(m, day, fee * 100, { shockwave: r() < (busy.shockwave ?? 0), laser: r() < (busy.laser ?? 0) });
      }
      // Now and then a session with nothing to charge (a free review): not a session for rent.
      if (r() < 0.04) addSession(m, day, 0);
    }
    months.set(id, m);
    // Tom's front desk is often a day or two behind with his invoices.
    if (id === "104" && last >= fromDay) {
      const list: UninvoicedAppt[] = [];
      for (let k = 0; k < 3; k++) {
        const day = addDays(last, -(2 + k * 4));
        if (day < fromDay) break;
        const type = UNINVOICED_TYPES[k % UNINVOICED_TYPES.length];
        list.push({ id: `u${month}${k}`, day, initials: INITIALS[(k * 3 + Number(month.slice(5))) % INITIALS.length], type, priceMinor: [7000, 9500, 8000][k % 3] });
      }
      uninvoiced.set(id, list);
    }
  }
  // Fiona's room bookings: Tuesdays 9 to 3 (a full day), and the odd Thursday evening, 5 to 8 (a half day).
  const rooms: Slot[] = [];
  const r = rng(Number(month.replace("-", "")) * 7);
  for (let day = fromDay; day <= last; day = addDays(day, 1)) {
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (wd === 2) for (let h = 9; h < 15; h++) rooms.push(slot(day, h));
    if (wd === 4 && r() < 0.5) for (let h = 17; h < 20; h++) rooms.push(slot(day, h));
  }
  return { months, uninvoiced, rooms };
}
const slot = (day: string, h: number): Slot => ({ startsAt: dublinTime(day, `${String(h).padStart(2, "0")}:00`), endsAt: dublinTime(day, `${String(h + 1).padStart(2, "0")}:00`) });

// ---------------------------------------------------------------- statements

const storeOf = (db: { rent?: RentStore }): RentStore => (db.rent ??= { edits: {}, sent: {} });
const k = (month: string, key: string) => `${month}:${key}`;
const sameView = (a: StatementView, b: StatementView) => JSON.stringify(a) === JSON.stringify(b);

export function buildStatements(db: { rent?: RentStore }, month: string, now: number): StatementsReport {
  const today = dublinDay(new Date(now).toISOString());
  const store = storeOf(db);
  const { fromDay, toDay } = periodRange(month);
  const figures = monthFigures(month, today);
  const rows: StatementRow[] = Object.entries(RENT_RULES).map(([key, rules]) => {
    const stats = figures.months.get(key) ?? emptyMonth(key);
    const edit = store.edits[k(month, key)] ?? null;
    const sent = store.sent[k(month, key)] ?? null;
    const split = splitBilled(stats.byDate, rules);
    const room = rules.rentModel === "room_rental";
    const autoLines = room ? roomLines(rules, figures.rooms) : [];
    const lines = room ? mergeLines(autoLines, edit?.itemised ?? [], edit?.removedAuto ?? []) : (edit?.itemised ?? []);
    const calc = calcRent({
      rules,
      sessions: stats.sessions,
      patientsOverride: edit?.patientsOverride ?? null,
      billed: split.billed,
      shockwave: stats.shockwave,
      laser: stats.laser,
      itemised: lines.map(({ label, amountMinor }) => ({ label, amountMinor })),
      adjustments: edit?.adjustments ?? [],
    });
    const name = rentName(key);
    const view: StatementView = { therapist: name, fromDay, toDay, invoiceDay: edit?.invoiceDay || prepareDay(month), calc, bankHolidays: split.bankHolidays };
    return {
      key,
      name,
      practitionerId: key.startsWith("name:") ? null : key,
      rules,
      noStatement: !!rules.noStatement,
      email: rules.statementEmail || null,
      sessions: stats.sessions,
      zeroInvoices: stats.zeroInvoices,
      // Room-rental tenants take payment themselves; their sessions aren't invoiced here, as expected.
      uninvoiced: room || key.startsWith("name:") ? [] : (figures.uninvoiced.get(key) ?? []),
      view,
      lines,
      autoLines,
      filename: statementFilename(name, month),
      edit,
      sent,
      changedSinceSent: !!sent && !sameView(sent.view, view),
      status: sent ? "sent" : edit ? "edited" : "draft",
    };
  });
  rows.sort((a, b) => Number(a.noStatement) - Number(b.noStatement) || a.name.localeCompare(b.name));
  return { month, label: monthName(month), fromDay, toDay, computedAt: new Date(now).toISOString(), rows, notes: [], withoutRules: [] };
}

export class RentError extends Error {
  status: number;
  needs?: "resend" | "uninvoiced";
  constructor(message: string, status = 400, needs?: "resend" | "uninvoiced") {
    super(message);
    this.status = status;
    this.needs = needs;
  }
}

export function findRow(db: { rent?: RentStore }, month: string, key: string, now: number) {
  const row = buildStatements(db, month, now).rows.find((r) => r.key === key);
  if (!row) throw new RentError("That therapist has no rent rules for this period.", 404);
  return row;
}

export function saveEdit(db: { rent?: RentStore }, month: string, key: string, e: Omit<StatementEdit, "updatedAt" | "updatedBy" | "removedAuto">, by: string, now: number) {
  const p = lineProblem(e.itemised, "itemised") ?? lineProblem(e.adjustments, "adjustment");
  if (p) throw new RentError(p);
  if (e.patientsOverride != null && !e.overrideReason.trim()) throw new RentError("Say why the number of patients is being changed.");
  const row = findRow(db, month, key, now);
  // Pre-filled lines are stored only where an owner changed or removed them, so Recalculate keeps bringing the diary's.
  const lines = row.autoLines.length ? linesToSave(row.autoLines, e.itemised) : { itemised: e.itemised.map(({ label, amountMinor }) => ({ label, amountMinor })), removedAuto: [] };
  const edit: StatementEdit = { ...e, ...lines, overrideReason: e.overrideReason.trim(), updatedAt: new Date(now).toISOString(), updatedBy: by };
  storeOf(db).edits[k(month, key)] = edit;
  return edit;
}

/** Last period's itemised lines, to start this one from (dates still need typing fresh). */
export function lastMonthLines(db: { rent?: RentStore }, month: string, key: string): Line[] {
  const [y, m] = month.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
  const store = storeOf(db);
  return store.sent[k(prev, key)]?.view.calc.itemised ?? store.edits[k(prev, key)]?.itemised ?? [];
}

const euro = (minor: number) => `€${(minor / 100).toFixed(2)}`;

/** Checks, then freezes the statement as sent. `deliver` puts the email in the demo Inbox and returns its id. */
export function sendStatement(
  db: { rent?: RentStore },
  month: string,
  key: string,
  by: string,
  confirm: { resend?: boolean; uninvoiced?: boolean },
  now: number,
  deliver: (to: string, subject: string, text: string, attachment: { filename: string; month: string; key: string }) => string | null
) {
  const row = findRow(db, month, key, now);
  if (row.noStatement) throw new RentError(`${row.name} is set to get no monthly statement.`);
  if (!row.email) throw new RentError(`There's no email for ${row.name}. Add one under Change rules.`);
  const last = row.sent?.sends.at(-1);
  if (last && !confirm.resend) throw new RentError(`Already sent on ${new Date(last.at).toLocaleDateString("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short" })} to ${last.to}. Send again?`, 409, "resend");
  const missing = row.uninvoiced?.length ?? 0;
  if (missing && !confirm.uninvoiced) throw new RentError(`${missing} appointment${missing === 1 ? " isn't" : "s aren't"} invoiced yet. Send anyway?`, 409, "uninvoiced");
  const words = statementEmail({ name: row.name, month });
  const to = emailList(row.email).join(", ");
  const outboxId = deliver(to, words.subject, words.text, { filename: row.filename, month, key });
  const log: SendLog = { at: new Date(now).toISOString(), by, to, totalMinor: row.view.calc.totalMinor, outboxId };
  storeOf(db).sent[k(month, key)] = { view: row.view, filename: row.filename, sends: [...(row.sent?.sends ?? []), log] };
  return { log, total: euro(row.view.calc.totalMinor), to };
}

/** The statement as sent, frozen: what Download gives once it's gone. */
export const sentRecord = (db: { rent?: RentStore }, month: string, key: string) => storeOf(db).sent[k(month, key)] ?? null;

/**
 * A believable history: last period's statements were all sent on its prepare day, and one of this period's has a
 * credit typed in already. Made the first time Rent statements is opened in a demo clinic.
 */
export function ensureRent(db: { rent?: RentStore }, now: number) {
  if (db.rent) return;
  db.rent = { edits: {}, sent: {} };
  const today = dublinDay(new Date(now).toISOString());
  const store = storeOf(db);
  const thisMonth = today >= prepareDay(today.slice(0, 7)) ? today.slice(0, 7) : new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 15)).toISOString().slice(0, 7);
  const [y, m] = thisMonth.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
  const sentAt = Date.parse(`${prepareDay(prev)}T10:15:00Z`);
  for (const row of buildStatements(db, prev, now).rows)
    if (!row.noStatement && row.email) sendStatement(db, prev, row.key, "Ruth Doyle (Owner)", { resend: true, uninvoiced: true }, Math.min(sentAt, now), () => null);
  store.edits[k(thisMonth, "103")] = {
    itemised: [],
    adjustments: [{ label: "Credit: treatment room 3 closed for repairs, 10 Nov", amountMinor: -4000 }],
    patientsOverride: null,
    overrideReason: "",
    invoiceDay: null,
    updatedAt: new Date(now - 3 * 3_600_000).toISOString(),
    updatedBy: "Ruth Doyle (Owner)",
  };
}
