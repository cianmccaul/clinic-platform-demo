/**
 * Weekly numbers in the demo (production reads Cliniko for these): the real figures (core/weekly-numbers.ts), worked out
 * from a made-up diary of the last 16 weeks and the next few. The demo stores only a fortnight of real-looking
 * appointments, so this history is generated: the same all week (seeded by the week), never saved.
 *
 * It's built to have something to show: most weeks between baseline and target, a couple of red weeks (a therapist off
 * sick, then a week of storms), and one therapist, Mark, whose patients drop out between visits (a follow-up problem:
 * a red CDNR and a low PVA) while his first visits rebook well.
 */
import { addDays, midnight, mondayOf, modalityOf, type Availability } from "@/core/kpi2";
import {
  DEFAULT_SETTINGS, computePeriod, normaliseSettings, periodOf, periodsBetween, prepare, matchesAny,
  type Figures, type Period, type PeriodKind, type PeriodResult, type WeeklyAppt, type WeeklySettings,
} from "@/core/weekly-numbers";
import { dublinDay } from "@/core/policy";
import { PRACTITIONERS, practitionerName, priceMinor, typeById } from "./clinic";
import { rng } from "./seed";

export type WeekNotes = { reviews: number | null; bottleneck: string; actions: string; updatedBy?: string; updatedAt?: string };
export type WeeklyStore = { notes: Record<string, WeekNotes>; settings: WeeklySettings | null; computedAt?: string };
export type Cached = PeriodResult & { computedAt: string; settingsVersion: number };
export type WeeklyPayload = {
  kind: PeriodKind;
  periods: Cached[];
  names: Record<string, string>;
  settings: WeeklySettings;
  notes: Record<string, WeekNotes>;
  check: { iaTypes: string[]; packageNames: string[] } | null;
  dataStart: string;
};

/** How far back the made-up diary goes: enough for 12+ weeks of rows, 8-week trends and a PVA in the month view. */
export const HISTORY_WEEKS = 16;

/** Each therapist's patients, as the generator plays them out. */
const STYLE: Record<string, { ias: number; plan: [number, number]; rebook: number; cancel: number; rebookAfterCancel: number; minutes: number; ia: string; ret: string }> = {
  "101": { ias: 5, plan: [6, 9], rebook: 0.92, cancel: 0.05, rebookAfterCancel: 0.8, minutes: 45, ia: "201", ret: "202" },
  // The follow-up problem: first visits rebook fine, then patients cancel and don't come back.
  "102": { ias: 4, plan: [4, 6], rebook: 0.9, cancel: 0.3, rebookAfterCancel: 0.12, minutes: 45, ia: "201", ret: "202" },
  "103": { ias: 4, plan: [3, 6], rebook: 0.7, cancel: 0.06, rebookAfterCancel: 0.7, minutes: 60, ia: "203", ret: "204" },
  "104": { ias: 5, plan: [5, 8], rebook: 0.84, cancel: 0.06, rebookAfterCancel: 0.75, minutes: 45, ia: "201", ret: "202" },
  "105": { ias: 1, plan: [3, 4], rebook: 0.95, cancel: 0.03, rebookAfterCancel: 0.8, minutes: 45, ia: "201", ret: "202" },
};

const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const iso = (day: string, min: number) => new Date(midnight(day) + min * 60_000).toISOString();
const plusMin = (t: string, m: number) => new Date(Date.parse(t) + m * 60_000).toISOString();

export const availabilities = (): Availability[] =>
  PRACTITIONERS.flatMap((p) => Object.entries(p.hours).map(([dow, h]) => ({ practitionerId: p.id, dayOfWeek: Number(dow), ranges: [[hm(h![0]), hm(h![1])]] as [number, number][] })));

/** The made-up diary, from HISTORY_WEEKS weeks back to four weeks ahead. Bad weeks are counted back from this week. */
export function weeklyDiary(today: string): { appts: WeeklyAppt[]; dataStart: string; shownFrom: string } {
  const thisMonday = mondayOf(today);
  const dataStart = addDays(thisMonday, -7 * HISTORY_WEEKS);
  // Generated from 8 weeks earlier, so the first weeks shown already have patients part-way through their plans.
  const genStart = addDays(dataStart, -7 * 8);
  const end = addDays(thisMonday, 28);
  const r = rng(Number(thisMonday.replaceAll("-", "")) + 77);
  const appts: WeeklyAppt[] = [];
  const used = new Map<string, number>(); // "pid|day" → next free minute
  let n = 0;
  let patients = 0;
  /** The bad weeks: 3 weeks ago Tom was off sick for three days; 7 weeks ago storms closed the clinic for two. */
  const weeksBack = (day: string) => Math.round((midnight(thisMonday) - midnight(mondayOf(day))) / (7 * 86_400_000));
  const closed = (pid: string, day: string) => {
    const wb = weeksBack(day);
    const wd = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
    return (wb === 3 && pid === "104" && wd >= 1 && wd <= 3) || (wb === 7 && (wd === 3 || wd === 4));
  };

  /** The first free time on or after `day` that this therapist works (and the clinic is open), or null past the end. */
  const place = (pid: string, day: string, minutes: number): string | null => {
    const p = PRACTITIONERS.find((x) => x.id === pid)!;
    for (let d = day, i = 0; i < 14 && d < end; d = addDays(d, 1), i++) {
      const h = p.hours[new Date(`${d}T12:00:00Z`).getUTCDay()];
      if (!h || closed(pid, d)) continue;
      const key = `${pid}|${d}`;
      const from = used.get(key) ?? hm(h[0]);
      if (from + minutes > hm(h[1])) continue;
      used.set(key, from + minutes + (r() < 0.35 ? 15 : 0)); // the odd gap
      return iso(d, from);
    }
    return null;
  };
  const push = (pid: string, patientId: string, typeId: string, startsAt: string, minutes: number, createdAt: string, o: Partial<WeeklyAppt> = {}) => {
    const t = typeById(typeId)!;
    const a: WeeklyAppt = {
      id: `w${++n}`, patientId, practitionerId: pid, typeName: t.name, modality: modalityOf(t.category, t.name), startsAt, endsAt: plusMin(startsAt, minutes),
      createdAt, cancelledAt: null, didNotArrive: false, priceMinor: priceMinor(typeId), bookedVia: "staff", ...o,
    };
    appts.push(a);
    return a;
  };

  // Each week, each therapist's new patients start a plan of weekly visits.
  for (let monday = genStart; monday < end; monday = addDays(monday, 7)) {
    const wb = weeksBack(monday);
    for (const [pid, s] of Object.entries(STYLE)) {
      const sick = wb === 3 && pid === "104";
      const storm = wb === 7;
      const count = Math.max(0, Math.round(s.ias * (sick ? 0.25 : storm ? 0.3 : 1) + (r() - 0.45) * 2));
      for (let i = 0; i < count; i++) {
        const patientId = `wp${++patients}`;
        const iaDay = addDays(monday, Math.floor(r() * 6));
        const iaAt = place(pid, iaDay, 60);
        if (!iaAt) continue;
        const online = r() < 0.6;
        const ia = push(pid, patientId, s.ia, iaAt, 60, new Date(Date.parse(iaAt) - (2 + r() * 8) * 86_400_000).toISOString(), { bookedVia: online ? "online" : "staff", didNotArrive: r() < (storm ? 0.08 : 0.015) });
        if (ia.didNotArrive || r() > s.rebook) continue;
        // Most book the next visit before leaving; some a day later, by phone or online.
        let prev = ia;
        const visits = s.plan[0] + Math.floor(r() * (s.plan[1] - s.plan[0] + 1));
        for (let v = 1; v < visits; v++) {
          const madeAt = r() < 0.8 ? plusMin(prev.endsAt, -5) : plusMin(prev.endsAt, 60 * (20 + r() * 20));
          const at = place(pid, addDays(dublinDay(prev.startsAt), 6 + Math.floor(r() * 3)), s.minutes);
          if (!at) break;
          const next = push(pid, patientId, s.ret, at, s.minutes, madeAt, { bookedVia: r() < 0.15 ? "online" : "staff" });
          // A cancellation: rebooked (a reschedule) or not (a CDNR, the end of the plan, unless they come back later).
          const stormy = weeksBack(dublinDay(at)) === 7;
          if (r() < s.cancel * (stormy ? 2.5 : 1)) {
            next.cancelledAt = new Date(Date.parse(at) - (6 + r() * 40) * 3_600_000).toISOString();
            if (r() < s.rebookAfterCancel) {
              const again = place(pid, addDays(dublinDay(at), 2 + Math.floor(r() * 3)), s.minutes);
              if (!again) break;
              prev = push(pid, patientId, s.ret, again, s.minutes, plusMin(next.cancelledAt, 30));
              continue;
            }
            // A quarter of those who drop out come back within a few weeks: reactivated.
            if (r() < 0.25) {
              const back = place(pid, addDays(dublinDay(at), 14 + Math.floor(r() * 21)), s.minutes);
              if (back) push(pid, patientId, s.ret, back, s.minutes, new Date(Date.parse(back) - 5 * 86_400_000).toISOString(), { bookedVia: "online" });
            }
            break;
          }
          if (r() < (stormy ? 0.08 : 0.012)) next.didNotArrive = true;
          prev = next;
        }
      }
    }
  }
  return { appts, dataStart: genStart, shownFrom: dataStart };
}


/** Every period of this kind, newest first, worked out from the made-up diary. */
export function weeklyPayload(store: WeeklyStore | undefined, kind: PeriodKind, now: number): WeeklyPayload {
  const today = dublinDay(new Date(now).toISOString());
  const settings = store?.settings ?? DEFAULT_SETTINGS;
  const { appts, dataStart, shownFrom } = weeklyDiary(today);
  const ctx = prepare({
    nowMs: now,
    appts,
    availabilities: availabilities(),
    unavailable: [],
    extra: [],
    excluded: [],
    iaPatterns: settings.iaPatterns,
    packages: null,
    dataStart,
    fullDataFrom: dataStart,
  });
  const computedAt = store?.computedAt ?? new Date(now).toISOString();
  const periods: Cached[] = periodsBetween(kind, shownFrom, today).map((p: Period) => ({ ...computePeriod(ctx, p), computedAt, settingsVersion: 1 }));
  const typeNames = [...new Set(appts.map((a) => a.typeName))];
  return {
    kind,
    periods,
    names: Object.fromEntries(PRACTITIONERS.map((p) => [p.id, practitionerName(p.id)])),
    settings,
    notes: store?.notes ?? {},
    check: { iaTypes: typeNames.filter((t) => matchesAny(t, settings.iaPatterns)), packageNames: [] },
    dataStart: shownFrom,
  };
}

/** The Overview's card: last finished week, the whole clinic. */
export function lastWeek(now: number): { period: Period; clinic: Figures } | null {
  const p = weeklyPayload(undefined, "week", now).periods.find((x) => x.complete);
  return p ? { period: p.period, clinic: p.clinic } : null;
}

export const saveSettings = (store: WeeklyStore, v: unknown) => (store.settings = normaliseSettings(v));

/** A couple of weeks already have notes, as they would in a real Monday meeting. */
export function seedNotes(today: string): Record<string, WeekNotes> {
  const monday = mondayOf(today);
  const at = (weeks: number) => new Date(midnight(addDays(monday, -7 * weeks + 7)) + 9.5 * 3_600_000).toISOString();
  return {
    [addDays(monday, -7 * 3)]: {
      reviews: 1,
      bottleneck: "Tom off sick Tuesday to Thursday: 14 appointments moved, and his new patients went to Sarah's waitlist.",
      actions: "Reception to ring Tom's moved patients for a time this week. Open two extra Saturday slots.",
      updatedBy: "Ruth Doyle (Owner)",
      updatedAt: at(3),
    },
    [addDays(monday, -7 * 2)]: {
      reviews: 3,
      bottleneck: "Mark's CDNR is high again: patients cancel after the second or third visit and don't rebook.",
      actions: "Mark to explain the full plan at the first visit. Reception to offer the next time before cancelling a booking.",
      updatedBy: "Ruth Doyle (Owner)",
      updatedAt: at(2),
    },
    [addDays(monday, -7)]: { reviews: 2, bottleneck: "", actions: "", updatedBy: "Ruth Doyle (Owner)", updatedAt: at(1) },
  };
}
