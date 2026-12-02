/**
 * Timesheets (production's app/api/staff/timesheets and lib/timesheets.ts): your own, clock in and out (the top bar's
 * button and the page), add, change and delete entries, future days included (planned work for the monthly payroll).
 * Owners see and correct everyone's (timesheets:all); everyone else only their own.
 * The demo starts each person with a few weeks of made-up entries; changes are kept with the rest of the demo.
 */
import { addDays, entryProblems, isTimesheetType, nowIrishMinutes, overlapping, parseClock, type TimesheetType } from "@/core/timesheets";
import { can } from "@/core/roles";
import { dublinDay } from "@/core/policy";
import { mondayOf } from "@/core/tasks";
import { PERSONAS, currentRole, staffLabel } from "../../roles";
import { audit, nextNum, type Db } from "../db";
import { fail, ok, route } from "../router";

export type TsEntry = {
  id: string;
  userId: string;
  name: string;
  type: TimesheetType;
  day: string;
  startMin: number;
  endMin: number | null;
  breakMin: number;
  notes: string;
  updatedAt: string;
  updatedByName: string | null;
};

const todayOf = (now: number) => dublinDay(new Date(now).toISOString());
const everyone = () => [PERSONAS.owner, PERSONAS.admin, PERSONAS.therapist];

/** The made-up history: weekdays of the last five weeks for the three people you can be, one day of leave for reception. */
export function timesheets(db: Db, now: number): TsEntry[] {
  if (db.timesheets) return db.timesheets;
  const today = todayOf(now);
  const out: TsEntry[] = [];
  const from = mondayOf(addDays(today, -35));
  for (let d = from, i = 0; d < today; d = addDays(d, 1), i++) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    for (const p of everyone())
      out.push({
        id: `ts${p.id}${d}`,
        userId: p.id,
        name: p.name,
        type: i === 10 && p.id === "staff_joan" ? "annual_leave" : "worked",
        day: d,
        startMin: 8 * 60 + 30 + (i % 3) * 10,
        endMin: 17 * 60 + (i % 2) * 15,
        breakMin: 30,
        notes: "",
        updatedAt: new Date(now).toISOString(),
        updatedByName: null,
      });
  }
  db.timesheets = out;
  return out;
}

const me = () => PERSONAS[currentRole()];
const seeAll = () => can(currentRole(), "timesheets:all");

route("GET", "/api/staff/timesheets", (db, now, req) => {
  const today = todayOf(now);
  const p = me();
  const all = seeAll();
  const people = all ? everyone().map((x) => ({ id: x.id, name: x.name })) : [{ id: p.id, name: p.name }];
  const asked = req.url.searchParams.get("person") ?? p.id;
  const person = all ? asked : p.id;
  const from = req.url.searchParams.get("from") ?? mondayOf(addDays(today, -7));
  const to = req.url.searchParams.get("to") ?? today;
  const list = timesheets(db, now);
  const entries = list
    .filter((e) => e.day >= from && e.day <= to && (person === "all" ? people.some((x) => x.id === e.userId) : e.userId === person))
    .sort((a, b) => (a.day === b.day ? a.startMin - b.startMin : a.day < b.day ? 1 : -1));
  const open = list.find((e) => e.userId === p.id && e.type === "worked" && e.endMin == null) ?? null;
  return ok({ me: { id: p.id, name: p.name, enabled: p.timesheets, seeAll: all }, people, person, from, to, today, entries, open: open && { id: open.id, day: open.day, startMin: open.startMin } });
});

route("POST", "/api/staff/timesheets/clock", (db, now, req) => {
  const p = me();
  const today = todayOf(now);
  const nowMin = nowIrishMinutes(new Date(now));
  const list = timesheets(db, now);
  const open = list.find((e) => e.userId === p.id && e.type === "worked" && e.endMin == null);
  const by = staffLabel(currentRole());
  if (req.body?.action === "in") {
    if (open) return fail(409, { error: "You're already clocked in." });
    if (nowMin >= 1439) return fail(409, { error: "It's nearly midnight. Add the shift by hand instead." });
    list.push({ id: `ts${nextNum(db)}`, userId: p.id, name: p.name, type: "worked", day: today, startMin: nowMin, endMin: null, breakMin: 0, notes: "", updatedAt: new Date(now).toISOString(), updatedByName: p.name });
    audit(db, now, { actor: "reception", by, action: "timesheet.clock_in" });
    return ok({ ok: true, message: "Clocked in." });
  }
  if (req.body?.action !== "out") return fail(400, { error: "Clock in or out?" });
  if (!open) return fail(409, { error: "You're not clocked in." });
  if (open.day !== today) return fail(409, { error: `You were clocked in on ${open.day} and didn't clock out. Edit that entry to add the end time.` });
  open.endMin = Math.min(Math.max(nowMin, open.startMin + 1), 1439);
  open.updatedAt = new Date(now).toISOString();
  audit(db, now, { actor: "reception", by, action: "timesheet.clock_out" });
  return ok({ ok: true, message: "Clocked out." });
});

/** The form's body → an entry, or the first problem in plain words (production's toInput and entryProblems). */
function input(body: any, today: string) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const startMin = parseClock(String(body?.start ?? ""));
  const endMin = String(body?.end ?? "").trim() ? parseClock(String(body.end)) : null;
  if (startMin == null) return "Enter a start time.";
  if (String(body?.end ?? "").trim() && endMin == null) return "Enter the end time like 17:30.";
  const e = { type: body?.type, day: String(body?.day ?? ""), startMin, endMin, breakMin: Number(body?.breakMin ?? 0) || 0, notes: String(body?.notes ?? "") };
  if (!isTimesheetType(e.type)) return "Choose a type.";
  const problems = entryProblems(e as never, today);
  return problems.length ? problems.join(" ") : (e as Omit<TsEntry, "id" | "userId" | "name" | "updatedAt" | "updatedByName">);
}

/** Whose timesheet: your own, or anyone's for owners. */
function whose(person: unknown) {
  const p = me();
  const id = typeof person === "string" && person ? person : p.id;
  if (id !== p.id && !seeAll()) return null;
  return everyone().find((x) => x.id === id) ?? null;
}

route("POST", "/api/staff/timesheets", (db, now, req) => {
  const who = whose(req.body?.person);
  if (!who) return fail(403, { error: "You can only change your own timesheet." });
  const e = input(req.body, todayOf(now));
  if (typeof e === "string") return fail(400, { error: e });
  const list = timesheets(db, now);
  const entry: TsEntry = { id: `ts${nextNum(db)}`, userId: who.id, name: who.name, ...e, updatedAt: new Date(now).toISOString(), updatedByName: me().name };
  const clash = overlapping(entry, list.filter((x) => x.userId === who.id));
  list.push(entry);
  audit(db, now, { actor: "reception", by: staffLabel(currentRole()), action: "timesheet.add", note: `${who.name} ${entry.day}` });
  return ok({ ok: true, message: "Saved.", id: entry.id, warnings: clash.length ? ["It overlaps another entry that day."] : [] });
});

route("PATCH", "/api/staff/timesheets/:id", (db, now, req) => {
  const list = timesheets(db, now);
  const entry = list.find((x) => x.id === req.params.id);
  if (!entry || !whose(entry.userId)) return fail(404, { error: "That entry isn't there any more." });
  const e = input(req.body, todayOf(now));
  if (typeof e === "string") return fail(400, { error: e });
  Object.assign(entry, e, { updatedAt: new Date(now).toISOString(), updatedByName: me().name });
  const clash = overlapping(entry, list.filter((x) => x.userId === entry.userId));
  audit(db, now, { actor: "reception", by: staffLabel(currentRole()), action: "timesheet.edit", note: `${entry.name} ${entry.day}` });
  return ok({ ok: true, message: "Saved.", warnings: clash.length ? ["It overlaps another entry that day."] : [] });
});

route("DELETE", "/api/staff/timesheets/:id", (db, now, req) => {
  const list = timesheets(db, now);
  const i = list.findIndex((x) => x.id === req.params.id);
  if (i < 0 || !whose(list[i].userId)) return fail(404, { error: "That entry isn't there any more." });
  const [gone] = list.splice(i, 1);
  audit(db, now, { actor: "reception", by: staffLabel(currentRole()), action: "timesheet.delete", note: `${gone.name} ${gone.day}` });
  return ok({ ok: true, message: "Deleted." });
});
