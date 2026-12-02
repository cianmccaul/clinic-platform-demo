/**
 * Weekly numbers (27 Nov 2026): the clinic's "top 10 numbers" from a practice-coaching course the owners follow, and
 * the same numbers per therapist, worked out from Cliniko every week instead of typed in by hand. Pure: the server reads
 * Cliniko (in the demo, demo/server/weekly.ts makes up a diary), this works out every figure. Unit-tested in
 * tests/core/weekly-numbers.test.ts. The page shows DEFINITIONS under "How these are worked out", so keep the two in step.
 *
 * Builds on core/kpi2.ts (Irish days, therapists' available time) rather than repeating it.
 */
import { REBOOK_HOURS, addDays, buildAvailability, dublin, midnight, mondayOf, type Appt, type Availability, type Block } from "./kpi2.ts";

/** Cliniko holds the clinic's appointments from here (an older system before). The demo passes its own (WeeklyInput). */
export const DATA_START = "2026-10-15";
/** The older system was still in use until 3 Nov 2026, so weeks before 2 Nov may be incomplete in Cliniko. */
export const FULL_DATA_FROM = "2026-11-02";
export const dataNote = (dataStart = DATA_START) =>
  `Data from Cliniko starts ${new Date(`${dataStart}T12:00:00Z`).toLocaleDateString("en-IE", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })}; PVA needs 13+ weeks of history.`;
export const CDNR_DECIDE_HOURS = 48;
export const REACTIVATE_WEEKS = 8;
export const PVA_IAS = 30;
export const PVA_MIN_AGE_WEEKS = 13;
/** A package counts for a rebooked IA if bought from the IA day to this many days after it. */
export const PACKAGE_DAYS = 14;
/** A finished week is kept as worked out once every figure in it is final: the 7-day rebook needs 8 days. */
export const SETTLE_DAYS = 8;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---------- settings ----------

export const CLINIC_KEYS = ["ias", "returns", "iasRebooked", "seen", "cdnr", "dna", "reactivated", "online", "staff", "reviews"] as const;
export type ClinicKey = (typeof CLINIC_KEYS)[number];
export type TargetPair = { target: number; baseline: number };

/** The clinic's ten numbers, in the order the owners' weekly sheet has them. */
export const CLINIC_COLUMNS: { key: ClinicKey; section: string; label: string; lowerBetter?: boolean }[] = [
  { key: "ias", section: "Traffic", label: "New patients (IAs)" },
  { key: "returns", section: "Sales", label: "Return patient appointments" },
  { key: "iasRebooked", section: "Conversion", label: "IAs that rebooked" },
  { key: "seen", section: "Fulfilment", label: "Total appointments seen" },
  { key: "cdnr", section: "Fulfilment", label: "Cancelled, did not rebook (CDNR)", lowerBetter: true },
  { key: "dna", section: "Fulfilment", label: "Did not attend (DNA)", lowerBetter: true },
  { key: "reactivated", section: "Fulfilment", label: "CDNRs reactivated" },
  { key: "online", section: "Fulfilment", label: "Booked online" },
  { key: "staff", section: "Fulfilment", label: "Booked by staff" },
  { key: "reviews", section: "Ascend", label: "Positive Google reviews" },
];

export type WeeklySettings = {
  /** Appointment type names matching any of these (case-insensitive regular expressions) are initial assessments. */
  iaPatterns: string[];
  /** Appointment types or billable items matching any of these are a package / plan of care. */
  packagePatterns: string[];
  /** The owners' weekly targets and baselines. */
  targets: Record<ClinicKey, TargetPair>;
};

export const DEFAULT_SETTINGS: WeeklySettings = {
  iaPatterns: ["^1\\.", "new patient"],
  packagePatterns: ["package", "plan of care"],
  targets: {
    ias: { target: 22, baseline: 16 },
    returns: { target: 85, baseline: 66 },
    iasRebooked: { target: 18, baseline: 12 },
    seen: { target: 105, baseline: 85 },
    cdnr: { target: 24, baseline: 12 }, // as typed on the owners' sheet; flagged on the page (targetsLookOff)
    dna: { target: 1, baseline: 3 },
    reactivated: { target: 3, baseline: 1 },
    online: { target: 30, baseline: 22 },
    staff: { target: 80, baseline: 65 },
    reviews: { target: 2, baseline: 1 },
  },
};

/** A stored value made safe: anything missing or odd falls back to the defaults. Bad patterns are dropped. */
export function normaliseSettings(v: unknown): WeeklySettings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<WeeklySettings>;
  const pats = (x: unknown, d: string[]) => {
    const list = Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && s.trim() !== "" && validPattern(s)).map((s) => s.trim()) : null;
    return list && list.length ? list : d;
  };
  const targets = { ...DEFAULT_SETTINGS.targets };
  const t = (o.targets ?? {}) as Partial<Record<ClinicKey, Partial<TargetPair>>>;
  for (const k of CLINIC_KEYS) {
    const num = (n: unknown, d: number) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : d);
    targets[k] = { target: num(t[k]?.target, targets[k].target), baseline: num(t[k]?.baseline, targets[k].baseline) };
  }
  return { iaPatterns: pats(o.iaPatterns, DEFAULT_SETTINGS.iaPatterns), packagePatterns: pats(o.packagePatterns, DEFAULT_SETTINGS.packagePatterns), targets };
}

export function validPattern(s: string): boolean {
  try {
    new RegExp(s, "i");
    return s.length <= 100;
  } catch {
    return false;
  }
}

export const matchesAny = (name: string, patterns: string[]) => patterns.some((p) => new RegExp(p, "i").test(name));

// ---------- inputs ----------

export type WeeklyAppt = Appt & {
  /** How the booking was made: the Hub's online booking (or a waitlist / payment link) or Cliniko's online booking, or by staff. */
  bookedVia: "online" | "staff";
  /** No such marker exists in Cliniko today. When one does: an IA marked with it leaves the IA figures, a visit marked with it isn't a drop-off. */
  discharged?: boolean;
};

export type WeeklyInput = {
  nowMs: number;
  /** The clinic business's appointments (cancelled ones too), therapist-only blocks left out. */
  appts: WeeklyAppt[];
  availabilities: Availability[];
  unavailable: Block[];
  extra: Block[];
  /** Practitioners left out entirely: room-rental tenants and the Treatment Room practitioners. */
  excluded: string[];
  /** When the diary's history starts and when it's complete (default DATA_START, FULL_DATA_FROM). The demo's moves with today. */
  dataStart?: string;
  fullDataFrom?: string;
  iaPatterns: string[];
  /** Null when the clinic doesn't sell packages in Cliniko (no appointment type or billable item named like one). */
  packages: { typePatterns: string[]; purchases: { patientId: string; atMs: number }[] } | null;
};

/**
 * Who made a booking. The Hub writes "Booked online —" in the notes of every appointment it books, and
 * "Booked by reception by phone" when reception took it; anything else came from Cliniko itself, where
 * an online booking carries the patient's IP address / policy acceptance.
 */
export function bookedVia(a: { notes?: string | null; booking_ip_address?: string | null; online_booking_policy_accepted?: boolean | null }): "online" | "staff" {
  const notes = String(a.notes ?? "");
  if (/Booked online —/.test(notes)) return /Booked by reception/i.test(notes) ? "staff" : "online";
  return a.booking_ip_address || a.online_booking_policy_accepted != null ? "online" : "staff";
}

// ---------- periods ----------

export type PeriodKind = "week" | "month" | "quarter";
/** [from, to): Irish days, `to` is the first day after. */
export type Period = { kind: PeriodKind; key: string; from: string; to: string; label: string };

const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IE", { timeZone: "UTC", ...o });
const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const addMonths = (day: string, n: number) => {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};
const quarterStart = (day: string) => {
  const m = Number(day.slice(5, 7));
  return `${day.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, "0")}-01`;
};

export function periodOf(kind: PeriodKind, day: string): Period {
  if (kind === "week") {
    const from = mondayOf(day);
    return { kind, key: from, from, to: addDays(from, 7), label: `Week of ${fmt(from, { day: "numeric", month: "short", year: "numeric" })}` };
  }
  if (kind === "month") {
    const from = monthStart(day);
    return { kind, key: from.slice(0, 7), from, to: addMonths(from, 1), label: fmt(from, { month: "long", year: "numeric" }) };
  }
  const from = quarterStart(day);
  const q = (Number(from.slice(5, 7)) - 1) / 3 + 1;
  return { kind, key: `${from.slice(0, 4)}-Q${q}`, from, to: addMonths(from, 3), label: `Q${q} ${from.slice(0, 4)}` };
}

/** Every period of this kind from the one holding `fromDay` to the one holding `today`, newest first. */
export function periodsBetween(kind: PeriodKind, fromDay: string, today: string): Period[] {
  const out: Period[] = [];
  for (let p = periodOf(kind, fromDay); p.from <= today; p = periodOf(kind, p.to)) out.push(p);
  return out.reverse();
}

// ---------- the figures ----------

export type Counts = {
  /** Appointments in the period, up to now, that went ahead or were missed: seen + DNA + CDNR. */
  appts: number;
  seen: number;
  ias: number;
  /** IAs whose patient had their next appointment booked by 48 hours after the IA ended (the Overview's rule, core/kpi2.ts). */
  iasRebooked: number;
  /** ...by the end of the IA day ("before leaving"), and by the end of the 7th day after it. */
  iasRebookedSameDay: number;
  iasRebooked7: number;
  returns: number;
  /** Rebooked IAs who bought a package; null when packages aren't used. */
  packages: number | null;
  cdnr: number;
  /** Cancellations in the period that can't be judged yet (less than 48 hours ago). */
  cdnrPending: number;
  dna: number;
  reactivated: number;
  online: number;
  staff: number;
  patientsSeen: number;
  droppedOff: number;
  availableMin: number;
  treatingMin: number;
};
export type Figures = Counts & { pva: { value: number | null; n: number } | null };
export type PeriodResult = { period: Period; complete: boolean; partialData: boolean; clinic: Figures; therapists: Record<string, Figures> };

const empty = (packages: boolean): Counts => ({
  appts: 0, seen: 0, ias: 0, iasRebooked: 0, iasRebookedSameDay: 0, iasRebooked7: 0, returns: 0, packages: packages ? 0 : null, cdnr: 0, cdnrPending: 0, dna: 0,
  reactivated: 0, online: 0, staff: 0, patientsSeen: 0, droppedOff: 0, availableMin: 0, treatingMin: 0,
});

const ms = (iso: string) => Date.parse(iso);
const attended = (a: WeeklyAppt) => !a.cancelledAt && !a.didNotArrive;
const endOfDay = (t: number) => midnight(addDays(dublin(t).day, 1));
/** The Hub's one rebook rule (core/kpi2.ts, the Overview): booked by 48 hours after the appointment ended. */
const rebookBy = (a: WeeklyAppt) => ms(a.endsAt) + REBOOK_HOURS * HOUR;

/** Everything worked out once per input, shared by every period. */
export function prepare(input: WeeklyInput) {
  const excluded = new Set(input.excluded);
  const isIA = (a: WeeklyAppt) => matchesAny(a.typeName, input.iaPatterns);
  const byPatient = new Map<string, WeeklyAppt[]>();
  for (const a of input.appts) (byPatient.get(a.patientId) ?? byPatient.set(a.patientId, []).get(a.patientId)!).push(a);
  for (const l of byPatient.values()) l.sort((x, y) => ms(x.startsAt) - ms(y.startsAt));
  const av = buildAvailability(input);

  /** Did the patient have a later appointment than `a`, booked (and not yet cancelled) at `byMs`? `after` defaults to a's start. */
  const bookedLater = (a: WeeklyAppt, byMs: number, after = ms(a.startsAt)) =>
    (byPatient.get(a.patientId) ?? []).some((b) => b.id !== a.id && ms(b.startsAt) > after && ms(b.createdAt) <= byMs && !(b.cancelledAt && ms(b.cancelledAt) <= byMs));

  /** A cancellation is a CDNR when, 48 hours after it, the patient had no later appointment booked. Null: too soon to tell. */
  const isCdnr = (a: WeeklyAppt): boolean | null => {
    const c = ms(a.cancelledAt!);
    const decide = c + CDNR_DECIDE_HOURS * HOUR;
    if (decide > input.nowMs) return null;
    return !bookedLater(a, decide, c);
  };

  // CDNR patients who booked again within 8 weeks: counted when they booked.
  const reactivations: { patientId: string; atMs: number }[] = [];
  for (const a of input.appts) {
    if (!a.cancelledAt || excluded.has(a.practitionerId) || ms(a.startsAt) > input.nowMs || isCdnr(a) !== true) continue;
    const c = ms(a.cancelledAt);
    const next = (byPatient.get(a.patientId) ?? [])
      .filter((b) => b.id !== a.id && ms(b.createdAt) > c + CDNR_DECIDE_HOURS * HOUR)
      .sort((x, y) => ms(x.createdAt) - ms(y.createdAt))[0];
    if (next && ms(next.createdAt) - c <= REACTIVATE_WEEKS * 7 * DAY) reactivations.push({ patientId: a.patientId, atMs: ms(next.createdAt) });
  }

  const purchases = new Map<string, number[]>();
  if (input.packages) {
    const add = (p: string, t: number) => (purchases.get(p) ?? purchases.set(p, []).get(p)!).push(t);
    for (const a of input.appts) if (!a.cancelledAt && matchesAny(a.typeName, input.packages.typePatterns)) add(a.patientId, ms(a.createdAt));
    for (const p of input.packages.purchases) add(p.patientId, p.atMs);
  }
  const boughtPackage = (ia: WeeklyAppt) => {
    const d0 = midnight(dublin(ms(ia.startsAt)).day);
    const d1 = d0 + (PACKAGE_DAYS + 1) * DAY;
    return (purchases.get(ia.patientId) ?? []).some((t) => t >= d0 && t < d1);
  };

  return { input, excluded, isIA, byPatient, av, bookedLater, isCdnr, reactivations, boughtPackage };
}
export type Prepared = ReturnType<typeof prepare>;

/**
 * PVA (patient visit average): the last 30 IAs seen more than 13 weeks before `endMs` (with one therapist,
 * or anyone's for the clinic); for each, the patient's attended visits with that IA's therapist from the
 * IA up to now. Null before there's 13 weeks of Cliniko history; n says how many IAs it's from.
 */
export function pva(ctx: Prepared, endMs: number, practitionerId: string | null): { value: number | null; n: number } | null {
  const cutoff = endMs - PVA_MIN_AGE_WEEKS * 7 * DAY;
  if (cutoff < midnight(ctx.input.dataStart ?? DATA_START)) return null;
  const ias = ctx.input.appts
    .filter((a) => attended(a) && ctx.isIA(a) && !ctx.excluded.has(a.practitionerId) && (practitionerId == null || a.practitionerId === practitionerId) && ms(a.startsAt) <= cutoff)
    .sort((x, y) => ms(y.startsAt) - ms(x.startsAt))
    .slice(0, PVA_IAS);
  if (!ias.length) return { value: null, n: 0 };
  const visits = ias.map(
    (ia) => (ctx.byPatient.get(ia.patientId) ?? []).filter((b) => attended(b) && b.practitionerId === ia.practitionerId && ms(b.startsAt) >= ms(ia.startsAt) && ms(b.startsAt) <= ctx.input.nowMs).length
  );
  return { value: visits.reduce((s, v) => s + v, 0) / ias.length, n: ias.length };
}

/** One period's figures for the clinic and each therapist (anyone with an appointment or working hours in it). */
export function computePeriod(ctx: Prepared, period: Period): PeriodResult {
  const { input, excluded, av } = ctx;
  const p0 = midnight(period.from);
  const p1 = midnight(period.to);
  const upTo = Math.min(p1, input.nowMs);
  const usePackages = !!input.packages;
  const clinic = empty(usePackages);
  const per = new Map<string, Counts>();
  const of = (pid: string) => per.get(pid) ?? per.set(pid, empty(usePackages)).get(pid)!;
  const lastSeen = new Map<string, Map<string, WeeklyAppt>>(); // "" = clinic
  const see = (key: string, a: WeeklyAppt) => {
    const m = lastSeen.get(key) ?? lastSeen.set(key, new Map()).get(key)!;
    const prev = m.get(a.patientId);
    if (!prev || ms(prev.startsAt) < ms(a.startsAt)) m.set(a.patientId, a);
  };

  for (const a of input.appts) {
    if (excluded.has(a.practitionerId)) continue;
    const t0 = ms(a.startsAt);
    const both = [clinic, of(a.practitionerId)];
    // Bookings made in the period, by who made them.
    const made = ms(a.createdAt);
    if (made >= p0 && made < upTo) for (const c of both) c[a.bookedVia]++;
    if (t0 < p0 || t0 >= upTo) continue;
    if (a.cancelledAt) {
      const cd = ctx.isCdnr(a);
      for (const c of both) {
        if (cd == null) c.cdnrPending++;
        else if (cd) {
          c.cdnr++;
          c.appts++;
        }
      }
      continue;
    }
    for (const c of both) c.appts++;
    if (a.didNotArrive) {
      for (const c of both) c.dna++;
      continue;
    }
    const lenMin = Math.max(0, ms(a.endsAt) - t0) / 60_000;
    of(a.practitionerId).treatingMin += lenMin;
    if (av.practitioners.has(a.practitionerId)) clinic.treatingMin += lenMin; // the clinic's rate only counts therapists with working hours
    see("", a);
    see(a.practitionerId, a);
    const ia = ctx.isIA(a);
    for (const c of both) c.seen++;
    if (!ia) {
      for (const c of both) c.returns++;
      continue;
    }
    if (a.discharged) continue; // discharged at the IA: no follow-up needed, so not an IA to rebook
    for (const c of both) c.ias++;
    if (ctx.bookedLater(a, endOfDay(t0))) for (const c of both) c.iasRebookedSameDay++;
    if (ctx.bookedLater(a, rebookBy(a))) {
      for (const c of both) c.iasRebooked++;
      if (usePackages && ctx.boughtPackage(a)) for (const c of both) c.packages!++;
    }
    if (ctx.bookedLater(a, endOfDay(t0) + 7 * DAY)) for (const c of both) c.iasRebooked7++;
  }

  // Drop-off: patients seen whose last visit in the period had nothing booked after it by 48 hours after it ended.
  for (const [key, m] of lastSeen) {
    const c = key === "" ? clinic : of(key);
    c.patientsSeen = m.size;
    for (const a of m.values()) if (!a.discharged && !ctx.bookedLater(a, rebookBy(a))) c.droppedOff++;
  }

  // Available time, up to now for the running period.
  for (const pid of av.practitioners) {
    if (excluded.has(pid)) continue;
    let min = 0;
    for (let day = period.from; day < period.to; day = addDays(day, 1)) for (const [s, e] of av.at(pid, day)) min += Math.max(0, Math.min(e, upTo) - Math.max(s, p0)) / 60_000;
    if (min > 0) of(pid).availableMin += min;
    clinic.availableMin += min;
  }

  const reactivated = new Set(ctx.reactivations.filter((r) => r.atMs >= p0 && r.atMs < upTo).map((r) => r.patientId));
  clinic.reactivated = reactivated.size;

  const withPva = period.kind !== "week";
  const fig = (c: Counts, pid: string | null): Figures => ({ ...c, pva: withPva ? pva(ctx, upTo, pid) : null });
  const therapists: Record<string, Figures> = {};
  for (const [pid, c] of per) if (c.appts || c.availableMin || c.online || c.staff) therapists[pid] = fig(c, pid);
  return { period, complete: p1 <= input.nowMs, partialData: period.from < (input.fullDataFrom ?? FULL_DATA_FROM), clinic: fig(clinic, null), therapists };
}

// ---------- rates ----------

const ratio = (n: number | null, d: number) => (n != null && d > 0 ? n / d : null);
export const iaRebookPct = (c: Counts) => ratio(c.iasRebooked, c.ias);
export const iaRebookSameDayPct = (c: Counts) => ratio(c.iasRebookedSameDay, c.ias);
export const iaRebook7Pct = (c: Counts) => ratio(c.iasRebooked7, c.ias);
export const packagePct = (c: Counts) => ratio(c.packages, c.iasRebooked);
/** (CDNR + DNA) ÷ (attended + DNA + CDNR): cancellations that were rebooked aren't in the bottom number. */
export const cdnrPct = (c: Counts) => ratio(c.cdnr + c.dna, c.appts);
export const dropOffPct = (c: Counts) => ratio(c.droppedOff, c.patientsSeen);
export const utilisationPct = (c: Counts) => ratio(c.treatingMin, c.availableMin);

// ---------- gold standards and targets ----------

export type Gold = "meets" | "close" | "below";
export const GOLD = {
  iaRebook: { label: "IA Rebook Rate", standard: "90%+", meets: 0.9, close: 0.8, lowerBetter: false, hint: "An initial-assessment problem: look at how the first visit ends and how the plan is explained." },
  package: { label: "Package Rate", standard: "50% of rebooked IAs", meets: 0.5, close: 0.4, lowerBetter: false, hint: "An initial-assessment problem: is a plan of care offered at the first visit?" },
  cdnr: { label: "CDNR", standard: "under 8%", meets: 0.08, close: 0.1, lowerBetter: true, hint: "A follow-up problem: patients are dropping out between visits." },
  pva: { label: "PVA", standard: "6+", meets: 6, close: 5, lowerBetter: false, hint: "A follow-up problem: patients stop before their plan is finished." },
  utilisation: { label: "Utilisation", standard: "70%+", meets: 0.7, close: 0.6, lowerBetter: false, hint: "" },
} as const;
export type GoldKey = keyof typeof GOLD;

export function goldBadge(key: GoldKey, v: number | null | undefined): Gold | null {
  if (v == null) return null;
  const g = GOLD[key];
  // "under 8%" is strict; the others are "or more".
  if (g.lowerBetter) return v < g.meets ? "meets" : v < g.close ? "close" : "below";
  return v >= g.meets ? "meets" : v >= g.close ? "close" : "below";
}

export type Band = "met" | "between" | "below";
/** Against the owners' target and baseline: met the target, between baseline and target, or worse than the baseline. */
export function targetBand(v: number | null | undefined, t: TargetPair, lowerBetter = false): Band | null {
  if (v == null) return null;
  if (lowerBetter) return v <= t.target ? "met" : v <= t.baseline ? "between" : "below";
  return v >= t.target ? "met" : v >= t.baseline ? "between" : "below";
}
/** A target on the wrong side of its baseline (the sheet's CDNR row: 24 vs 12 where lower is better). */
export const targetsLookOff = (t: TargetPair, lowerBetter = false) => (lowerBetter ? t.target > t.baseline : t.target < t.baseline);

// ---------- Copy numbers (to paste into the owners' spreadsheet) ----------

const n = (v: number | null | undefined) => (v == null ? "" : String(v));
const pctCell = (r: number | null) => (r == null ? "" : `${Math.round(r * 100)}%`);
const hrs = (min: number) => String(Math.round((min / 60) * 10) / 10);

/** The clinic's row, in the sheet's column order. */
export function clinicCopyCells(c: Counts, reviews: number | null): string[] {
  return CLINIC_COLUMNS.map(({ key }) => (key === "reviews" ? n(reviews) : n(c[key as Exclude<ClinicKey, "reviews">])));
}

export const THERAPIST_COLUMNS = ["Appts", "IAs", "Rebooked", "IA Rebook %", "Packages", "Package %", "CDNR", "DNAs", "CDNR %", "Drop-off %", "Available hours", "Treating hours", "Utilisation %", "PVA"] as const;

/** A therapist's row, in the sheet's column order (PVA only on month and quarter views). */
export function therapistCopyCells(f: Figures): string[] {
  const cells = [
    n(f.appts), n(f.ias), n(f.iasRebooked), pctCell(iaRebookPct(f)), n(f.packages), pctCell(packagePct(f)), n(f.cdnr), n(f.dna), pctCell(cdnrPct(f)),
    pctCell(dropOffPct(f)), hrs(f.availableMin), hrs(f.treatingMin), pctCell(utilisationPct(f)),
  ];
  if (f.pva) cells.push(f.pva.value == null ? "" : String(Math.round(f.pva.value * 10) / 10));
  return cells;
}

export const tsv = (cells: string[]) => cells.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t");

// ---------- definitions shown on the page ----------

export const DEFINITIONS: { label: string; text: string }[] = [
  { label: "Weeks", text: "Monday to Sunday, Irish time. The running week, month or quarter counts up to now. Finished weeks are kept as worked out; Recalculate works them out again." },
  { label: "IA (new patient)", text: "An attended appointment whose type matches the IA list in Settings (by default, names starting “1.” or containing “New patient”)." },
  { label: "Rebooked IA", text: "The patient's next appointment with the clinic, with any therapist, was booked by 48 hours after the IA ended: the same rule as “Rebooked” on the Overview and the KPI page. Shown underneath: “same day (before leaving)”, booked by the end of the IA day, and “within 7 days”, by the end of the 7th day after it." },
  { label: "Package", text: "A rebooked IA whose patient bought a package or plan of care (an appointment type or billable item named like one) from the IA day to 14 days after. Shown as “–, not used yet” while the clinic sells none." },
  { label: "CDNR", text: "A cancelled appointment in the week where, 48 hours after the cancellation, the patient had no later appointment booked. Late cancellations count. A reschedule (a new booking made at the same time) doesn't. Cancellations under 48 hours old aren't judged yet." },
  { label: "CDNR reactivated", text: "Patients with a CDNR in the 8 weeks before who have since booked again, counted in the week they booked." },
  { label: "DNA", text: "Appointments in the week marked Did not arrive." },
  { label: "Appts", text: "Appointments that week that went ahead or were missed: attended + DNA + CDNR. A cancellation that was rebooked isn't counted. Total appointments seen counts only the attended ones; Return patient appointments are those that aren't IAs." },
  { label: "CDNR %", text: "(CDNR + DNA) ÷ (attended + DNA + CDNR), i.e. ÷ Appts." },
  { label: "Drop-off %", text: "Patients seen whose last visit of the week had no next appointment booked by 48 hours after it ended (the same rebook rule), ÷ patients seen. Per therapist, the next appointment can be with anyone." },
  { label: "Booked online / by staff", text: "Bookings made in the week. Online: the Hub's booking page, a waitlist or payment link the patient paid, or Cliniko's own online booking. By staff: everything else (reception, therapists, the answering service, the Hub's phone booking)." },
  { label: "Available and treating hours", text: "Available: each therapist's hours in Cliniko, plus one-off shifts, less time off (bank holidays with no appointments count as closed). Treating: the length of attended appointments. Utilisation = treating ÷ available; the clinic figure counts only therapists with hours in Cliniko." },
  { label: "PVA", text: "The last 30 IAs seen more than 13 weeks before the end of the period; for each, the patient's attended visits with that therapist from the IA up to now, averaged. Month and quarter views only." },
  { label: "Left out", text: "Room-rental tenants, the Treatment Room practitioners, the Room Rentals business and therapist-only blocks." },
  { label: "Reviews", text: "There's no Google reviews feed: owners type the number in each week." },
];
