/**
 * Production's rent statement tests (tests/rent-statement.test.ts, tests/room-lines.test.ts), with golden statements
 * invented for the demo (tests/fixtures/rent-demo.ts) in place of the clinic's real ones.
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { calcRent, defaultStatementMonth, emailListProblem, emailListText, lineProblem, periodPreparedOn, prepareDay, splitBilled, statementEmail, statementFilename, type Billed } from "../../core/rent-statement.ts";
import { capacityPct, periodMonthFor, periodRange, tierIndexFor, tiersOf, type TherapistRules } from "../../core/rent-rules.ts";
import { linesToSave, mergeLines, roomBookingLines, sessions } from "../../core/room-lines.ts";
import { GOLDEN } from "../fixtures/rent-demo.ts";

const B = (weekday = 0, saturday = 0, sunday = 0, bankHoliday = 0): Billed => ({ weekday: weekday * 100, saturday: saturday * 100, sunday: sunday * 100, bankHoliday: bankHoliday * 100 });

test("REQ-RENT-001 golden: the demo's statements to the cent", () => {
  for (const c of GOLDEN) {
    const r = calcRent({ rules: c.rules, sessions: c.sessions, billed: c.billed, shockwave: c.shockwave ?? 0, laser: c.laser ?? 0, itemised: c.itemised, adjustments: c.adjustments });
    assert.equal(r.totalMinor, c.expected.totalMinor, `${c.name}: total`);
    if (c.expected.capacityPct != null) assert.equal(r.capacityPct, c.expected.capacityPct, `${c.name}: capacity`);
    if (c.expected.weekdayPct != null) assert.equal(r.weekdayPct, c.expected.weekdayPct, `${c.name}: weekday rate`);
    assert.equal(r.capApplied, !!c.expected.capApplied, `${c.name}: cap`);
    assert.equal(r.retainerApplied, !!c.expected.retainerApplied, `${c.name}: retainer`);
  }
});

test("REQ-RENT-002 golden details: shares, gross, machine fee after the cap", () => {
  const nora = GOLDEN[0];
  const r = calcRent({ rules: nora.rules, sessions: nora.sessions, billed: nora.billed, shockwave: 9, laser: 0 });
  assert.deepEqual(r.lines.map((l) => [l.kind, l.shareMinor]), [["weekday", 272000], ["saturday", 26600]]);
  assert.equal(r.grossMinor, 298600);
  assert.equal(r.machineMinor, 7200);
  assert.equal(r.machineRuleText, "€8 per session");
  assert.equal(r.hasCapacity, true);
  const elaine = calcRent({ rules: GOLDEN[2].rules, sessions: 66, billed: GOLDEN[2].billed, shockwave: 0, laser: 0 });
  assert.equal(elaine.hasCapacity, false, "fixed %: no capacity boxes or tier table");
  assert.equal(elaine.rentMinor, 180000);
  assert.equal(calcRent({ rules: GOLDEN[1].rules, sessions: 50, billed: GOLDEN[1].billed, shockwave: 0, laser: 0 }).machineRuleText, "Fixed €60/mo");
});

const base: TherapistRules = { maxPatients: 100, tiers: [], rentModel: "variable_capacity", rentCap: 2500, minRetainer: 300, saturdayPct: 0.35, sundayPct: 0.3, machineMode: "none" };

test("REQ-RENT-003 cap and retainer: cap 0 is no cap; the retainer is a floor; fixed_amount has neither", () => {
  assert.equal(calcRent({ rules: { ...base, rentCap: 0 }, sessions: 50, billed: B(10000), shockwave: 0, laser: 0 }).rentMinor, 460000);
  const low = calcRent({ rules: base, sessions: 1, billed: B(100), shockwave: 0, laser: 0 });
  assert.equal(low.rentMinor, 30000);
  assert.equal(low.retainerApplied, true);
  const fixed = calcRent({ rules: { ...base, rentModel: "fixed_amount", fixedMonthlyRent: 50, machineMode: "fixed_monthly", machineMonthlyFee: 20 }, sessions: 0, billed: B(9999), shockwave: 0, laser: 0 });
  assert.equal(fixed.rentMinor, 5000);
  assert.equal(fixed.lines.length, 0);
  assert.equal(fixed.capApplied || fixed.retainerApplied, false);
  assert.equal(fixed.totalMinor, 7000);
});

test("REQ-RENT-004 patients override changes capacity and tier only, never the billed amounts", () => {
  const a = calcRent({ rules: base, sessions: 40, billed: B(1000), shockwave: 0, laser: 0 });
  const b = calcRent({ rules: base, sessions: 40, patientsOverride: 75, billed: B(1000), shockwave: 0, laser: 0 });
  assert.equal(a.weekdayPct, 0.5);
  assert.equal(b.weekdayPct, 0.43);
  assert.equal(b.patients, 75);
  assert.equal(b.lines[0].billedMinor, a.lines[0].billedMinor);
});

test("REQ-RENT-005 itemised lines and manual adjustments are added after everything else", () => {
  const r = calcRent({ rules: base, sessions: 50, billed: B(1000), shockwave: 0, laser: 0, itemised: [{ label: "Room, 3 Nov", amountMinor: 8000 }], adjustments: [{ label: "Credit for broken couch", amountMinor: -2500 }] });
  assert.equal(r.rentMinor, 46000);
  assert.equal(r.totalMinor, 46000 + 8000 - 2500);
});

test("REQ-RENT-006 days: hybrid bank holidays (Irish + extra dates) at their own rate; others by weekday", () => {
  const byDate = { "2026-10-26": { billedMinor: 10000 }, "2026-10-24": { billedMinor: 5000 }, "2026-10-27": { billedMinor: 7000 }, "2026-12-24": { billedMinor: 1000 } };
  const plain = splitBilled(byDate, base);
  assert.deepEqual(plain.billed, { weekday: 18000, saturday: 5000, sunday: 0, bankHoliday: 0 }); // 26 Oct is a Monday (a bank holiday)
  const hybrid = splitBilled(byDate, { ...base, rentModel: "hybrid_complex", hybridBHDates: "2026-12-24, junk" });
  assert.deepEqual(hybrid.billed, { weekday: 7000, saturday: 5000, sunday: 0, bankHoliday: 11000 });
  assert.deepEqual(hybrid.bankHolidays, ["2026-10-26", "2026-12-24"]);
});

test("REQ-RENT-007 machine fee: per session counts shockwave and laser; none is zero", () => {
  assert.equal(calcRent({ rules: { ...base, machineMode: "per_session", machineFeePerSession: 15 }, sessions: 50, billed: B(1000), shockwave: 2, laser: 3 }).machineMinor, 7500);
  assert.equal(calcRent({ rules: base, sessions: 50, billed: B(1000), shockwave: 2, laser: 3 }).machineMinor, 0);
});

test("REQ-RENT-008 capacity rounds to a whole %, tiers include both ends, above every tier is the last", () => {
  assert.equal(capacityPct(34, 45), 76); // 75.6%
  assert.equal(capacityPct(101, 200), 51); // 50.5%
  const t = tiersOf(base);
  assert.equal(tierIndexFor(45, t), 0);
  assert.equal(tierIndexFor(46, t), 1);
  assert.equal(tierIndexFor(130, t), t.length - 1);
});

test("REQ-RENT-009 periods: the 29th to the 28th; prepared on the 29th (1 March in a short February); the page opens on the one just ended", () => {
  assert.deepEqual(periodRange("2026-11"), { fromDay: "2026-10-29", toDay: "2026-11-28" });
  assert.deepEqual(periodRange("2027-03"), { fromDay: "2027-03-01", toDay: "2027-03-28" });
  assert.equal(periodMonthFor("2026-11-29"), "2026-12");
  assert.equal(prepareDay("2026-11"), "2026-11-29");
  assert.equal(prepareDay("2027-02"), "2027-03-01");
  assert.equal(periodPreparedOn("2027-03-01"), "2027-02");
  assert.equal(defaultStatementMonth("2026-11-24"), "2026-10");
  assert.equal(defaultStatementMonth("2026-12-02"), "2026-11");
});

test("REQ-RENT-010 filename, email words, address lists, line checks", () => {
  assert.equal(statementFilename("Nora Quinn", "2026-11"), "Nora Quinn_November_2026.pdf");
  assert.equal(statementFilename("Maeve Corrigan – Yoga", "2026-11"), "Maeve Corrigan – Yoga_November_2026.pdf");
  const e = statementEmail({ name: "Nora Quinn", month: "2026-11" });
  assert.equal(e.subject, "Your Northbank statement for November 2026");
  assert.match(e.text, /^Hi Nora,\n\nPlease see your invoice attached for November 2026\./);
  assert.equal(emailListText("B@x.example; a@y.example b@x.example"), "b@x.example, a@y.example");
  assert.match(emailListProblem("a@x.example, nope")!, /nope/);
  assert.match(lineProblem([{ label: "x", amountMinor: -1 }], "itemised")!, /negative/);
  assert.equal(lineProblem([{ label: "x", amountMinor: -1 }], "adjustment"), null);
  assert.match(lineProblem([{ label: " ", amountMinor: 1 }], "adjustment")!, /description/);
});

const at = (day: string, h: number, m = 0) => `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`; // Irish winter time is UTC
const hours = (day: string, from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ startsAt: at(day, from + i), endsAt: at(day, from + i + 1) }));

test("REQ-RENT-011 room rental: back-to-back hours are one session; over 5 hours a full day, 5 or less a half day; hourly otherwise", () => {
  assert.equal(sessions([...hours("2026-11-03", 9, 15), ...hours("2026-11-03", 17, 18)]).length, 2);
  const rules: TherapistRules = { maxPatients: null, tiers: [], rentModel: "room_rental", roomFullDay: 90, roomHalfDay: 55 };
  const lines = roomBookingLines([...hours("2026-11-03", 9, 15), ...hours("2026-11-05", 9, 14)], rules);
  assert.deepEqual(lines.map((l) => [l.label, l.amountMinor]), [["November 3rd Full Day Rate (9 - 3PM)", 9000], ["November 5th Half Day Rate (9 - 2PM)", 5500]]);
  const hourly = roomBookingLines([...hours("2026-11-18", 17, 19), ...hours("2026-11-22", 10, 12)], { ...rules, roomFullDay: undefined, roomHalfDay: undefined, roomHourly: 16, roomHourlySunday: 20 });
  assert.deepEqual(hourly.map((l) => [l.label, l.amountMinor]), [["November 18th (5-7PM)", 3200], ["November 22nd (10-12PM)", 4000]]);
});

test("REQ-RENT-012 an owner's edits to pre-filled lines stick; lines typed by hand are kept; removed ones stay off", () => {
  const rules: TherapistRules = { maxPatients: null, tiers: [], rentModel: "room_rental", roomFullDay: 90, roomHalfDay: 55 };
  const auto = roomBookingLines([...hours("2026-11-03", 9, 15), ...hours("2026-11-10", 9, 15)], rules);
  const edited = [{ ...auto[0], amountMinor: 8000 }, { label: "Locker", amountMinor: 1000 }];
  const saved = linesToSave(auto, edited);
  assert.equal(saved.itemised.length, 2);
  assert.deepEqual(saved.removedAuto, [auto[1].key]);
  const merged = mergeLines(auto, saved.itemised, saved.removedAuto);
  assert.deepEqual(merged.map((l) => [l.amountMinor, !!l.edited]), [[8000, true], [1000, false]]);
});
