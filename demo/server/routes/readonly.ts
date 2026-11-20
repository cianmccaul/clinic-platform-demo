/**
 * The dashboard areas that are view-only in the demo, with made-up sample
 * data in the same shapes as production. Changes on these pages answer
 * "not part of the demo" (see the fallback in demo/install.ts).
 */
import { EMAIL_TEMPLATES, EMAIL_TEMPLATE_IDS } from "@/core/email-templates";
import { findClashes, MACHINES } from "@/core/machines";
import { findGuide, guidesFor, resolveShots } from "@/core/guides/catalog";
import { AUDIENCE_LABEL } from "@/core/guides/types";
import { can, guideAudiences } from "@/core/roles";
import { PERSONAS, currentRole } from "../../roles";
import { addDays, dublinDay } from "@/core/policy";
import { mondayOf } from "@/core/tasks";
import { describeRule, daysFor, type ShiftRuleInput } from "@/core/shifts";
import { BUSINESS, PRACTITIONERS, practitionerName, typeById } from "../clinic";
import { type Db, netPaidMinor, patientName } from "../db";
import { liveAppointments } from "../diary";
import { kpiAppointments } from "../kpis";
import { scorecard } from "../scorecard";
import { fail, ok, route } from "../router";

const plain = (n?: string) => (n ?? "").replace(/^\d+\.\s*/, "");
const todayOf = (now: number) => dublinDay(new Date(now).toISOString());

// ---- Machine clashes: worked out from the diary, like production

function clashes(db: Db, now: number) {
  const to = now + 7 * 86_400_000;
  const appts = liveAppointments(db)
    .filter((a) => Date.parse(a.ends_at) > now && Date.parse(a.starts_at) < to)
    .map((a) => ({ id: a.id, appointmentTypeId: a.appointment_type_id, startMs: Date.parse(a.starts_at), endMs: Date.parse(a.ends_at), a }));
  return findClashes(appts);
}

route("GET", "/api/admin/machine-clashes", (db, now, req) => {
  const groups = clashes(db, now);
  if (req.url.searchParams.get("count")) return ok({ count: groups.length });
  return ok({
    from: new Date(now).toISOString(),
    to: new Date(now + 7 * 86_400_000).toISOString(),
    clashes: groups.map((g) => ({
      machine: MACHINES[g.machine].label,
      startsAtISO: new Date(g.startMs).toISOString(),
      endsAtISO: new Date(g.endMs).toISOString(),
      appointments: g.bookings
        .sort((x, y) => x.startMs - y.startMs)
        .map(({ a }) => ({
          id: a.id, patientName: patientName(db.patients.find((p) => p.id === a.patient_id)), practitionerName: practitionerName(a.practitioner_id),
          treatment: plain(typeById(a.appointment_type_id)?.name), startsAtISO: a.starts_at, endsAtISO: a.ends_at, clinikoUrl: null,
        })),
    })),
  });
});

// ---- Not invoiced: paid online before Hub invoices started, so reception invoices them in Cliniko

route("GET", "/api/admin/uninvoiced", (db, now) => {
  const today = todayOf(now);
  const invoiced = new Set(db.invoices.map((i) => i.appointmentId));
  const rows = Object.values(db.bookings)
    .filter((b) => b.source !== "cliniko" && b.payments.length && b.startsAtISO < new Date(now).toISOString() && !invoiced.has(b.appointmentId))
    .sort((a, b) => b.startsAtISO.localeCompare(a.startsAtISO))
    .slice(0, 8)
    .map((b) => ({
      appointmentId: b.appointmentId, patientName: b.patientName ?? "", patientEmail: b.patientEmail ?? "", appointmentTypeName: plain(b.appointmentTypeName),
      practitionerName: practitionerName(b.practitionerId), startsAtISO: b.startsAtISO, status: b.status, lateCancellation: !!b.lateCancellation, netPaidMinor: netPaidMinor(b), clinikoUrl: "#",
    }));
  return ok({ from: addDays(today, -14), to: today, today, unchecked: 0, bookings: rows, hubInvoicesFrom: null });
});

// ---- Tasks (sample)

route("GET", "/api/staff/tasks", (_db, now) => {
  const today = todayOf(now);
  // Whoever is signed in first: their own list, then two colleagues.
  const meP = PERSONAS[currentRole()];
  const others = [PERSONAS.owner, PERSONAS.admin, { id: "staff_clare", name: "Clare Morgan" }].filter((p) => p.id !== meP.id).slice(0, 2);
  const people = [meP, ...others].map((p) => ({ id: p.id, name: p.name.split(" ")[0] }));
  const t = (i: number, title: string, who: number, band: "today" | "week" | "later", size: "S" | "M" | "L", done = false, priority: "normal" | "high" = "normal") => ({
    id: `t${i}`, title, notes: "", assigneeId: people[who].id, assigneeName: people[who].name, createdBy: meP.id, createdByName: meP.name, size, priority, band, position: i,
    dueDay: band === "today" ? today : null, repeating: false, doneAt: done ? new Date(now - 3_600_000).toISOString() : null, droppedAt: null, createdAt: new Date(now - 2 * 86_400_000).toISOString(),
  });
  const tasks = [
    t(1, "Call back the three patients from the waitlist board", 0, "today", "S", false, "high"),
    t(2, "Check the shockwave machine is booked for its service", 0, "week", "M"),
    t(3, "Order more appointment cards", 0, "later", "S"),
    t(4, "Reply to the insurer about last month's receipts", 0, "today", "M", true),
  ];
  const given = [t(5, "Restock the treatment rooms", 1, "today", "S"), t(6, "Send the November rota to the therapists", 2, "week", "M")];
  return ok({
    me: { id: meP.id, name: meP.name, manager: can(currentRole(), "staff:manage") }, today, monday: mondayOf(today),
    people: people.map((p, i) => ({ ...p, openPoints: [6, 1, 2][i] })), tasks, given,
    templates: [{ id: "tpl1", title: "Run the end-of-day card machine report", notes: "", assigneeId: PERSONAS.admin.id, assigneeName: "Joan", size: "S", priority: "normal", rule: { kind: "weekly", weekday: 4 }, createdBy: PERSONAS.owner.id }],
    progress: { mine: { done: 1, total: 4 }, team: { done: 3, total: 9 } },
    grove: { team: [0, 1, 2, 3].map((i) => ({ week: addDays(mondayOf(today), -7 * (3 - i)), done: [7, 9, 6, 3][i], total: [9, 10, 8, 9][i] })), mine: [0, 1, 2, 3].map((i) => ({ week: addDays(mondayOf(today), -7 * (3 - i)), done: [3, 4, 2, 1][i], total: [4, 4, 3, 4][i] })) },
    treeOff: false,
  });
});

// ---- Practitioner scorecard: each therapist's month, worked out from the demo's appointments

route("GET", "/api/admin/therapist-stats", (db, now, req) => {
  const month = req.url.searchParams.get("month") ?? todayOf(now).slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return fail(400, { error: "Pick a month." });
  const hours = Object.fromEntries(PRACTITIONERS.map((p) => [p.id, p.hours]));
  const names = Object.fromEntries(PRACTITIONERS.map((p) => [p.id, practitionerName(p.id)]));
  return ok({ data: scorecard({ appts: kpiAppointments(db, now), hours, names, month, nowMs: now }) });
});

// ---- Regular shifts (sample)

route("GET", "/api/admin/shifts", (_db, now) => {
  const today = todayOf(now);
  const rule = (id: string, r: ShiftRuleInput, createdBy: string) => {
    const days = daysFor(r.pattern, today, addDays(today, 60)).slice(0, 8);
    return { ...r, id, practitionerName: practitionerName(r.practitionerId), businessName: BUSINESS.business_name, description: describeRule(r), createdBy, createdAt: new Date(now - 20 * 86_400_000).toISOString(), days: days.map((day) => ({ day, status: "added" as const, booked: day === days[0] ? 3 : 0 })) };
  };
  return ok({
    today,
    businesses: [{ id: BUSINESS.id, name: BUSINESS.business_name }],
    practitioners: PRACTITIONERS.map((p) => ({ id: p.id, name: practitionerName(p.id), businessIds: [BUSINESS.id] })),
    rules: [
      rule("sh1", { practitionerId: "103", businessId: BUSINESS.id, start: "09:00", end: "13:00", pattern: { kind: "weeks_of_month", weekday: 6, weeks: [1, 3], fromDay: today } }, "Joan Walsh (Reception / admin)"),
      rule("sh2", { practitionerId: "102", businessId: BUSINESS.id, start: "10:00", end: "14:00", pattern: { kind: "every_n_weeks", firstDay: addDays(today, (6 - new Date(now).getUTCDay() + 7) % 7 || 7), every: 2 } }, "Ruth Doyle (Owner)"),
    ],
  });
});

// ---- Emails: the real templates, nothing saved

route("GET", "/api/admin/email-templates", () => ok({ templates: EMAIL_TEMPLATE_IDS.map((id) => ({ id, ...EMAIL_TEMPLATES[id], saved: null })) }));

// ---- Team and timesheets (sample)

const TEAM = [
  { id: "staff_ruth", name: "Ruth Doyle", email: "ruth@northbank.example", role: "owner", clinikoPractitionerId: null },
  { id: "staff_clare", name: "Clare Morgan", email: "clare@northbank.example", role: "owner", clinikoPractitionerId: "105" },
  { id: "staff_joan", name: "Joan Walsh", email: "joan@northbank.example", role: "admin", clinikoPractitionerId: null },
  { id: "staff_sarah", name: "Sarah Byrne", email: "sarah@northbank.example", role: "therapist", clinikoPractitionerId: "101" },
  { id: "staff_mark", name: "Mark Ryan", email: "mark@northbank.example", role: "therapist", clinikoPractitionerId: "102" },
  { id: "staff_lucy", name: "Lucy Chen", email: "lucy@northbank.example", role: "therapist", clinikoPractitionerId: "103" },
] as const;

route("GET", "/api/staff/team", () =>
  ok({
    me: PERSONAS[currentRole()].id, myRole: currentRole(),
    staff: TEAM.map((t) => ({ ...t, active: true, passkeys: t.role === "therapist" ? 1 : 2, computers: t.role === "therapist" ? 0 : 1, waitingDevices: [], timesheets: t.role !== "therapist", deviceApprover: t.id === PERSONAS.owner.id })),
  }),
);
route("GET", "/api/staff/practitioners", () => ok({ practitioners: PRACTITIONERS.map((p) => ({ id: p.id, name: practitionerName(p.id) })) }));

route("GET", "/api/staff/timesheets", (_db, now, req) => {
  const today = todayOf(now);
  // Everyone's timesheets are for owners (timesheets:all); everyone else sees their own.
  const role = currentRole();
  const meP = PERSONAS[role];
  const seeAll = can(role, "timesheets:all");
  const people = seeAll ? [PERSONAS.owner, PERSONAS.admin, PERSONAS.therapist].map((p) => ({ id: p.id, name: p.name })) : [{ id: meP.id, name: meP.name }];
  const asked = req.url.searchParams.get("person") ?? meP.id;
  const person = seeAll ? asked : meP.id;
  const from = req.url.searchParams.get("from") ?? mondayOf(addDays(today, -7));
  const to = req.url.searchParams.get("to") ?? today;
  const entries = [];
  for (let d = from, i = 0; d <= to; d = addDays(d, 1), i++) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6 || d >= today) continue;
    for (const p of people) {
      if (person !== "all" && person !== p.id) continue;
      entries.push({ id: `ts${p.id}${d}`, userId: p.id, name: p.name, type: i === 3 && p.id === "staff_joan" ? "annual_leave" : "worked", day: d, startMin: 8 * 60 + 30 + (i % 3) * 10, endMin: 17 * 60 + (i % 2) * 15, breakMin: 30, notes: "", updatedAt: new Date(now).toISOString(), updatedByName: null });
    }
  }
  return ok({ me: { id: meP.id, name: meP.name, enabled: meP.timesheets, seeAll }, people, person, from, to, today, entries, open: null });
});

// ---- Help guides: the demo's own guides, from the real catalogue code

route("GET", "/api/staff/guides", () => {
  const audiences = guideAudiences(currentRole());
  const order = [...audiences.filter((a) => a !== "patient").reverse(), "patient" as const];
  return ok({ limited: false, groups: order.map((a) => ({ audience: a, label: AUDIENCE_LABEL[a], guides: guidesFor([a]).map(({ slug, title, summary }) => ({ slug, title, summary })) })).filter((g) => g.guides.length) });
});
route("GET", "/api/staff/guides/:slug", (_db, _now, req) => {
  const guide = findGuide(req.params.slug);
  if (!guide) return fail(404, { error: "There's no guide at this address." });
  // Reception and owner guides are for those roles only (production: the same check).
  if (!(guideAudiences(currentRole()) as string[]).includes(guide.audience)) return fail(403, { error: "This guide isn't part of your role." });
  return ok({ guide, shots: resolveShots(guide) });
});
