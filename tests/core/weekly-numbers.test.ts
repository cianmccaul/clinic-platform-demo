/**
 * Production's tests for the weekly numbers (tests/go-to-numbers.test.ts), REQ-WEEK-001 to 022, with the demo's own
 * invented targets.
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { midnight, type Availability, type Block } from "../../core/kpi2.ts";
import {
  CLINIC_COLUMNS, DEFAULT_SETTINGS, bookedVia, cdnrPct, clinicCopyCells, computePeriod, dropOffPct, goldBadge, iaRebookPct, iaRebookSameDayPct, iaRebook7Pct, matchesAny,
  normaliseSettings, packagePct, periodOf, periodsBetween, prepare, pva, targetBand, targetsLookOff, therapistCopyCells, tsv, utilisationPct,
  type WeeklyAppt, type WeeklyInput,
} from "../../core/weekly-numbers.ts";

// Irish time helpers: "2026-11-02 10:00" → ISO.
const at = (day: string, hhmm = "10:00") => new Date(midnight(day) + (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))) * 60_000).toISOString();
const plusH = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3_600_000).toISOString();
let n = 0;
const appt = (day: string, hhmm: string, o: Partial<WeeklyAppt> = {}): WeeklyAppt => {
  const s = at(day, hhmm);
  return {
    id: String(++n),
    patientId: `p${n}`,
    practitionerId: "A",
    typeName: "Physiotherapy - Return Patient",
    modality: "physio",
    startsAt: s,
    endsAt: plusH(s, 1),
    createdAt: plusH(s, -7 * 24),
    cancelledAt: null,
    didNotArrive: false,
    priceMinor: 8000,
    bookedVia: "staff",
    ...o,
  };
};
const IA = "Physiotherapy - New Patient";
// Therapist A works Mon–Fri 09:00–17:00 (Cliniko numbering, Sunday = 0).
const avA: Availability[] = [1, 2, 3, 4, 5].map((d) => ({ practitionerId: "A", dayOfWeek: d, ranges: [[540, 1020]] }));
const input = (appts: WeeklyAppt[], o: Partial<WeeklyInput> = {}): WeeklyInput => ({
  nowMs: Date.parse("2026-11-27T12:00:00Z"),
  appts,
  availabilities: avA,
  unavailable: [],
  extra: [],
  excluded: [],
  iaPatterns: DEFAULT_SETTINGS.iaPatterns,
  packages: null,
  ...o,
});
const week = periodOf("week", "2026-11-02"); // Mon 2 – Sun 8 Nov
const run = (i: WeeklyInput, p = week) => computePeriod(prepare(i), p);

test("REQ-WEEK-001 IA types: names starting “1.” or containing New Patient; editable list", () => {
  const p = DEFAULT_SETTINGS.iaPatterns;
  assert.equal(matchesAny("1. Initial Assessment (60 mins)", p), true);
  assert.equal(matchesAny("Physiotherapy - New Patient", p), true);
  assert.equal(matchesAny("Massage - New patient 60", p), true);
  assert.equal(matchesAny("Physiotherapy - Return Patient", p), false);
  assert.equal(matchesAny("2. Follow up", p), false);
  assert.equal(matchesAny("Physio Assessment", ["assessment"]), true);
});

test("REQ-WEEK-002 IA rebook: 48 h after the IA ended (the Overview's rule), with same day and within 7 days underneath", () => {
  const sameDay = appt("2026-11-02", "10:00", { typeName: IA, patientId: "s" });
  const sameDayNext = appt("2026-11-09", "10:00", { patientId: "s", createdAt: at("2026-11-02", "11:05") });
  // Next day: IA ends Tue 10:00, booked Wed 08:30 (22.5 h later).
  const nextDay = appt("2026-11-03", "09:00", { typeName: IA, patientId: "d" });
  const nextDayNext = appt("2026-11-10", "09:00", { patientId: "d", createdAt: at("2026-11-04", "08:30") });
  // IA ends Wed 13:00; booked Fri 13:01, 48 h and a minute later: within 7 days only.
  const late = appt("2026-11-04", "12:00", { typeName: IA, patientId: "l" });
  const lateNext = appt("2026-11-12", "09:00", { patientId: "l", createdAt: at("2026-11-06", "13:01") });
  const never = appt("2026-11-05", "12:00", { typeName: IA, patientId: "x" });
  const r = run(input([sameDay, sameDayNext, nextDay, nextDayNext, late, lateNext, never])).clinic;
  assert.equal(r.ias, 4);
  assert.equal(r.iasRebooked, 2);
  assert.equal(r.iasRebookedSameDay, 1);
  assert.equal(r.iasRebooked7, 3);
  assert.equal(iaRebookPct(r), 0.5);
  assert.equal(iaRebookSameDayPct(r), 0.25);
  assert.equal(iaRebook7Pct(r), 0.75);
  assert.equal(r.returns, 0, "the follow-ups fall in the next week");
});

test("REQ-WEEK-003 a booking that was cancelled before the patient left isn't a rebook; IA counts by attended only", () => {
  const ia = appt("2026-11-02", "10:00", { typeName: IA, patientId: "c" });
  const booked = appt("2026-11-09", "10:00", { patientId: "c", createdAt: at("2026-11-02", "11:00"), cancelledAt: at("2026-11-02", "15:00") });
  const dnaIa = appt("2026-11-03", "10:00", { typeName: IA, didNotArrive: true });
  const r = run(input([ia, booked, dnaIa])).clinic;
  assert.equal(r.ias, 1);
  assert.equal(r.iasRebooked, 0);
  assert.equal(r.dna, 1);
});

test("REQ-WEEK-004 a reschedule isn't a CDNR", () => {
  const cancelled = at("2026-11-02", "08:00");
  const old = appt("2026-11-03", "10:00", { patientId: "r", cancelledAt: cancelled });
  const moved = appt("2026-11-05", "10:00", { patientId: "r", createdAt: cancelled });
  const r = run(input([old, moved])).clinic;
  assert.equal(r.cdnr, 0);
  assert.equal(r.appts, 1, "the rebooked cancellation isn't in Appts");
});

test("REQ-WEEK-005 a late cancel that rebooks within 48 h isn't a CDNR; one that doesn't is", () => {
  const c1 = at("2026-11-04", "08:00");
  const late = appt("2026-11-04", "10:00", { patientId: "l", cancelledAt: c1 });
  const rebooked = appt("2026-11-12", "10:00", { patientId: "l", createdAt: plusH(c1, 47) });
  const c2 = at("2026-11-05", "08:00");
  const lost = appt("2026-11-05", "10:00", { patientId: "q", cancelledAt: c2 });
  const tooLate = appt("2026-11-20", "10:00", { patientId: "q", createdAt: plusH(c2, 49) });
  const r = run(input([late, rebooked, lost, tooLate])).clinic;
  assert.equal(r.cdnr, 1);
  assert.equal(r.cdnrPending, 0);
});

test("REQ-WEEK-006 a cancellation under 48 h old isn't judged yet", () => {
  const now = Date.parse(at("2026-11-04", "12:00"));
  const c = appt("2026-11-04", "10:00", { cancelledAt: at("2026-11-03", "18:00") });
  const r = run(input([c], { nowMs: now })).clinic;
  assert.equal(r.cdnr, 0);
  assert.equal(r.cdnrPending, 1);
  assert.equal(run(input([c])).clinic.cdnr, 1);
});

test("REQ-WEEK-007 DNA, and CDNR % = (CDNR + DNA) ÷ (attended + DNA + CDNR)", () => {
  const moved = at("2026-11-01", "12:00");
  const list = [
    appt("2026-11-02", "09:00"),
    appt("2026-11-02", "10:00"),
    appt("2026-11-02", "11:00", { didNotArrive: true }),
    appt("2026-11-03", "11:00", { cancelledAt: at("2026-11-01", "11:00") }),
    // Cancelled and rebooked for the week after: not in the bottom number.
    appt("2026-11-04", "11:00", { patientId: "rb", cancelledAt: moved }),
    appt("2026-11-12", "11:00", { patientId: "rb", createdAt: moved }),
  ];
  const r = run(input(list)).clinic;
  assert.deepEqual([r.appts, r.seen, r.dna, r.cdnr], [4, 2, 1, 1]);
  assert.equal(cdnrPct(r), 0.5);
});

test("REQ-WEEK-008 CDNR reactivated: counted in the week they booked again, within 8 weeks", () => {
  const c = at("2026-10-20", "09:00");
  const cancelled = appt("2026-10-21", "10:00", { patientId: "z", cancelledAt: c });
  const back = appt("2026-11-16", "10:00", { patientId: "z", createdAt: at("2026-11-04", "15:00") });
  const c2 = at("2026-09-01", "09:00");
  const old = appt("2026-09-02", "10:00", { patientId: "y", cancelledAt: c2 });
  const backLate = appt("2026-11-16", "11:00", { patientId: "y", createdAt: at("2026-11-03", "15:00") }); // 9 weeks on
  const i = input([cancelled, back, old, backLate]);
  assert.equal(run(i).clinic.reactivated, 1);
  assert.equal(run(i, periodOf("week", "2026-10-19")).clinic.reactivated, 0);
  assert.equal(run(i, periodOf("week", "2026-10-19")).clinic.cdnr, 1);
});

test("REQ-WEEK-009 the 5-hour shift: available hours from a one-off shift, less time off; utilisation = treating ÷ available", () => {
  // B has no regular hours: a 5-hour shift on Sat 7 Nov, 09:00–14:00, and an hour off in it.
  const extra: Block[] = [{ practitionerId: "B", startsAt: at("2026-11-07", "09:00"), endsAt: at("2026-11-07", "14:00") }];
  const unavailable: Block[] = [{ practitionerId: "B", startsAt: at("2026-11-07", "13:00"), endsAt: at("2026-11-07", "14:00") }];
  const list = [
    appt("2026-11-07", "09:00", { practitionerId: "B" }),
    appt("2026-11-07", "10:00", { practitionerId: "B", endsAt: at("2026-11-07", "10:30") }),
    appt("2026-11-07", "11:00", { practitionerId: "B", didNotArrive: true }),
    appt("2026-11-02", "09:00"),
  ];
  const r = run(input(list, { extra, unavailable }));
  const b = r.therapists.B;
  assert.equal(b.availableMin, 4 * 60);
  assert.equal(b.treatingMin, 90);
  assert.equal(utilisationPct(b), 90 / 240);
  // A: Mon–Fri 8 hours a day, one hour seen.
  assert.equal(r.therapists.A.availableMin, 5 * 8 * 60);
  assert.equal(r.clinic.availableMin, 5 * 8 * 60 + 240);
  assert.equal(r.clinic.treatingMin, 150);
});

test("REQ-WEEK-010 the running week counts available time and appointments only up to now", () => {
  const now = Date.parse(at("2026-11-03", "12:00"));
  const r = run(input([appt("2026-11-03", "15:00"), appt("2026-11-02", "10:00")], { nowMs: now }));
  assert.equal(r.complete, false);
  assert.equal(r.clinic.availableMin, 8 * 60 + 3 * 60);
  assert.equal(r.clinic.appts, 1);
});

test("REQ-WEEK-011 PVA with fewer than 30 IAs: average visits with the IA's therapist, IAs over 13 weeks old only", () => {
  const nowMs = Date.parse("2027-03-01T12:00:00Z");
  const a1 = appt("2026-10-20", "10:00", { typeName: IA, patientId: "v1" });
  const a1f = ["2026-10-27", "2026-11-03"].map((d) => appt(d, "10:00", { patientId: "v1" }));
  const a1other = appt("2026-11-10", "10:00", { patientId: "v1", practitionerId: "B" }); // another therapist: not counted
  const a1dna = appt("2026-11-17", "10:00", { patientId: "v1", didNotArrive: true });
  const a2 = appt("2026-11-03", "10:00", { typeName: IA, patientId: "v2" });
  const a2f = ["2026-11-10", "2026-11-17", "2026-11-24", "2026-12-01"].map((d) => appt(d, "10:00", { patientId: "v2" }));
  const tooRecent = appt("2026-12-20", "10:00", { typeName: IA, patientId: "v3" });
  const ctx = prepare(input([a1, ...a1f, a1other, a1dna, a2, ...a2f, tooRecent], { nowMs }));
  assert.deepEqual(pva(ctx, nowMs, "A"), { value: 4, n: 2 }); // (3 + 5) ÷ 2
  assert.deepEqual(pva(ctx, nowMs, null), { value: 4, n: 2 });
  assert.deepEqual(pva(ctx, nowMs, "B"), { value: null, n: 0 });
  // Before 13 weeks of Cliniko history: blank.
  assert.equal(pva(ctx, Date.parse("2026-12-31T12:00:00Z"), "A"), null);
  // Month and quarter views carry it; weeks don't.
  assert.equal(computePeriod(ctx, periodOf("week", "2027-02-22")).clinic.pva, null);
  assert.deepEqual(computePeriod(ctx, periodOf("quarter", "2027-02-22")).clinic.pva, { value: 4, n: 2 });
});

test("REQ-WEEK-012 PVA takes only the last 30 IAs", () => {
  const nowMs = Date.parse("2027-06-01T12:00:00Z");
  const list: WeeklyAppt[] = [];
  for (let i = 0; i < 35; i++) {
    const day = new Date(Date.parse("2026-11-02T12:00:00Z") + i * 86_400_000).toISOString().slice(0, 10);
    const ia = appt(day, "10:00", { typeName: IA });
    list.push(ia);
    if (i < 5) list.push(appt("2027-01-05", "10:00", { patientId: ia.patientId })); // the 5 oldest have a 2nd visit
  }
  const r = pva(prepare(input(list, { nowMs })), nowMs, "A")!;
  assert.equal(r.n, 30);
  assert.equal(r.value, 1);
});

test("REQ-WEEK-013 drop-off: patients seen whose last visit of the week had nothing booked after it within 48 h", () => {
  const kept = appt("2026-11-02", "10:00", { patientId: "k" });
  const keptNext = appt("2026-11-12", "10:00", { patientId: "k", createdAt: at("2026-10-20") });
  const twice1 = appt("2026-11-03", "10:00", { patientId: "t" });
  const twice2 = appt("2026-11-05", "10:00", { patientId: "t", createdAt: at("2026-11-03", "10:30") }); // last visit: nothing after
  const discharged = appt("2026-11-06", "10:00", { patientId: "d", discharged: true });
  const nextMorning = appt("2026-11-06", "16:00", { patientId: "m" });
  const nextMorningNext = appt("2026-11-13", "16:00", { patientId: "m", createdAt: at("2026-11-07", "09:00") }); // within 48 h
  const r = run(input([kept, keptNext, twice1, twice2, discharged, nextMorning, nextMorningNext])).clinic;
  assert.equal(r.patientsSeen, 4);
  assert.equal(r.droppedOff, 1);
  assert.equal(dropOffPct(r), 1 / 4);
});

test("REQ-WEEK-014 packages: “–” (null) when not used; rebooked IAs who bought one within 14 days when they are", () => {
  const ia = appt("2026-11-02", "10:00", { typeName: IA, patientId: "pk" });
  const next = appt("2026-11-09", "10:00", { patientId: "pk", createdAt: at("2026-11-02", "11:00") });
  const ia2 = appt("2026-11-03", "10:00", { typeName: IA, patientId: "pk2" });
  const next2 = appt("2026-11-10", "10:00", { patientId: "pk2", createdAt: at("2026-11-03", "11:00") });
  const none = run(input([ia, next, ia2, next2])).clinic;
  assert.equal(none.packages, null);
  assert.equal(packagePct(none), null);
  const used = run(input([ia, next, ia2, next2], { packages: { typePatterns: ["package"], purchases: [{ patientId: "pk", atMs: Date.parse(at("2026-11-05")) }, { patientId: "pk2", atMs: Date.parse(at("2026-12-01")) }] } })).clinic;
  assert.equal(used.packages, 1);
  assert.equal(packagePct(used), 0.5);
});

test("REQ-WEEK-015 bookings made in the week, online or by staff; excluded practitioners left out", () => {
  const list = [
    appt("2026-11-20", "10:00", { createdAt: at("2026-11-02", "09:00"), bookedVia: "online" }),
    appt("2026-11-20", "11:00", { createdAt: at("2026-11-03", "09:00"), bookedVia: "online", cancelledAt: at("2026-11-04") }),
    appt("2026-11-20", "12:00", { createdAt: at("2026-11-08", "20:00") }),
    appt("2026-11-20", "13:00", { createdAt: at("2026-11-09", "09:00") }),
    appt("2026-11-03", "10:00", { practitionerId: "ROOM", createdAt: at("2026-11-02") }),
  ];
  const r = run(input(list, { excluded: ["ROOM"] }));
  assert.equal(r.clinic.online, 2);
  assert.equal(r.clinic.staff, 1);
  assert.equal(r.clinic.appts, 0);
  assert.equal(r.therapists.ROOM, undefined);
});

test("REQ-WEEK-016 therapist rows and return appointments", () => {
  const list = [appt("2026-11-02", "10:00", { typeName: IA }), appt("2026-11-02", "11:00"), appt("2026-11-02", "12:00", { practitionerId: "B" })];
  const r = run(input(list));
  assert.deepEqual([r.therapists.A.ias, r.therapists.A.returns, r.therapists.B.returns], [1, 1, 1]);
  assert.deepEqual([r.clinic.ias, r.clinic.returns, r.clinic.seen], [1, 2, 3]);
  assert.equal(r.partialData, false);
  assert.equal(run(input(list), periodOf("week", "2026-10-26")).partialData, true);
});

test("REQ-WEEK-017 gold-standard badges", () => {
  assert.equal(goldBadge("iaRebook", 0.9), "meets");
  assert.equal(goldBadge("iaRebook", 0.85), "close");
  assert.equal(goldBadge("iaRebook", 0.5), "below");
  assert.equal(goldBadge("cdnr", 0.08), "close", "under 8% is strict");
  assert.equal(goldBadge("cdnr", 0.07), "meets");
  assert.equal(goldBadge("cdnr", 0.2), "below");
  assert.equal(goldBadge("utilisation", 0.7), "meets");
  assert.equal(goldBadge("pva", 5.5), "close");
  assert.equal(goldBadge("package", null), null);
});

test("REQ-WEEK-018 the owners' targets: met / between / below, lower is better for CDNR and DNA; CDNR's row is flagged", () => {
  const t = DEFAULT_SETTINGS.targets;
  assert.equal(targetBand(22, t.ias), "met");
  assert.equal(targetBand(16, t.ias), "between");
  assert.equal(targetBand(15, t.ias), "below");
  assert.equal(targetBand(1, t.dna, true), "met");
  assert.equal(targetBand(3, t.dna, true), "between");
  assert.equal(targetBand(4, t.dna, true), "below");
  assert.equal(targetsLookOff(t.cdnr, true), true);
  assert.equal(targetsLookOff(t.dna, true), false);
  assert.equal(targetsLookOff(t.ias), false);
  const flagged = CLINIC_COLUMNS.filter((c) => targetsLookOff(t[c.key], c.lowerBetter)).map((c) => c.key);
  assert.deepEqual(flagged, ["cdnr"]);
});

test("REQ-WEEK-019 Copy numbers: tab-separated, in the sheet's column order", () => {
  const list = [appt("2026-11-02", "10:00", { typeName: IA }), appt("2026-11-02", "11:00", { didNotArrive: true }), appt("2026-11-02", "12:00", { bookedVia: "online", createdAt: at("2026-11-02", "08:00") })];
  const r = run(input(list));
  const cells = clinicCopyCells(r.clinic, 2);
  assert.equal(cells.length, 10);
  assert.equal(tsv(cells), ["1", "1", "0", "2", "0", "1", "0", "1", "0", "2"].join("\t"));
  assert.equal(tsv(clinicCopyCells(r.clinic, null)).endsWith("\t"), true, "no reviews typed in: blank cell");
  const t = therapistCopyCells(r.therapists.A);
  assert.equal(t.length, 13);
  assert.deepEqual(t.slice(0, 4), ["3", "1", "0", "0%"]);
  assert.deepEqual(t.slice(4, 6), ["", ""], "packages not used: blank");
  assert.equal(tsv(["a\tb", "c\nd"]), "a b\tc d");
});

test("REQ-WEEK-020 periods: weeks Mon–Sun, months, quarters, newest first", () => {
  assert.deepEqual(periodOf("week", "2026-11-08"), { kind: "week", key: "2026-11-02", from: "2026-11-02", to: "2026-11-09", label: "Week of 2 Nov 2026" });
  assert.equal(periodOf("month", "2026-11-27").to, "2026-12-01");
  assert.deepEqual(periodOf("quarter", "2026-11-27"), { kind: "quarter", key: "2026-Q4", from: "2026-10-01", to: "2027-01-01", label: "Q4 2026" });
  const weeks = periodsBetween("week", "2026-10-15", "2026-11-27");
  assert.equal(weeks[0].key, "2026-11-23");
  assert.equal(weeks.at(-1)!.key, "2026-10-12");
  assert.equal(weeks.length, 7);
  assert.deepEqual(periodsBetween("quarter", "2026-10-15", "2027-01-02").map((p) => p.key), ["2027-Q1", "2026-Q4"]);
});

test("REQ-WEEK-021 settings: stored values made safe", () => {
  assert.deepEqual(normaliseSettings(null), DEFAULT_SETTINGS);
  const s = normaliseSettings({ iaPatterns: ["(bad", " initial "], targets: { ias: { target: 25 }, dna: { target: -1, baseline: 2 } } });
  assert.deepEqual(s.iaPatterns, ["initial"]);
  assert.deepEqual(s.targets.ias, { target: 25, baseline: 16 });
  assert.deepEqual(s.targets.dna, { target: 1, baseline: 2 });
  assert.deepEqual(normaliseSettings({ iaPatterns: [] }).iaPatterns, DEFAULT_SETTINGS.iaPatterns);
});

test("REQ-WEEK-022 who made a booking: the Hub's own notes, then Cliniko's online-booking marks", () => {
  assert.equal(bookedVia({ notes: "Booked online — paid in full via Stripe: 80.00 EUR (ref pi_1)" }), "online");
  assert.equal(bookedVia({ notes: "Booked online — paid in full via Stripe: 80.00 EUR (ref pi_1)\nBooked from the waitlist; paid by payment link." }), "online");
  assert.equal(bookedVia({ notes: "Booked online — paid in full via Stripe: 80.00 EUR (ref pi_1)\nBooked by reception by phone; card taken over the phone." }), "staff");
  assert.equal(bookedVia({ notes: "Booked online — deposit paid via Stripe\nBooked by reception by phone; paid by payment link." }), "staff");
  assert.equal(bookedVia({ notes: null, booking_ip_address: "1.2.3.4" }), "online");
  assert.equal(bookedVia({ notes: "", online_booking_policy_accepted: true }), "online");
  assert.equal(bookedVia({ notes: "Knee, see GP letter" }), "staff");
});
