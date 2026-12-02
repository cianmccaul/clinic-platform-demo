/**
 * The demo's role switcher ("Viewing as", demo/roles.ts): who you're signed in as, the sidebar and home page that
 * follow from it (the real core/nav.ts), and the pretend server refusing what the role doesn't include, the way
 * production's requireStaff does.
 */
import { afterEach, describe, expect, test } from "vitest";
import { homeLabel, navLabels } from "@/core/nav";
import { PERMISSIONS, can } from "@/core/roles";
import type { Db } from "@/demo/server/db";
import { NOT_FOUND, NOT_YOUR_ROLE, dispatch, routeNeed, staffRoutes } from "@/demo/server/router";
import { ROUTE_FEATURES, ROUTE_NEEDS } from "@/demo/server/permissions";
import { featureVisible } from "@/core/features";
import { currentFeatures } from "@/demo/features";
import { seedDb } from "@/demo/server/seed";
import { DEFAULT_ROLE, DEMO_ROLES, PERSONAS, currentRole, demoMe, parseRole, resetDemoRole, setDemoRole, type DemoRole } from "@/demo/roles";
import { pageAfterSwitch } from "@/demo/switch-role";
import "@/demo/server/routes";

const NOW = Date.parse("2026-11-10T09:15:00Z");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function call(db: Db, method: string, path: string, body?: unknown): { status: number; json: any } {
  const res = dispatch(db, NOW, method, new URL(path, "http://demo.local"), body);
  if (!res) throw new Error(`no route for ${method} ${path}`);
  return { status: res.status ?? 200, json: res.json };
}
const as = (role: DemoRole) => setDemoRole(role);
afterEach(() => resetDemoRole());

describe("who you are", () => {
  test("Owner by default, so the first view is the richest; anything unknown is Owner too", () => {
    expect(DEFAULT_ROLE).toBe("owner");
    expect(currentRole()).toBe("owner");
    expect(parseRole(undefined)).toBe("owner");
    expect(parseRole("superadmin")).toBe("owner");
    expect(parseRole("therapist")).toBe("therapist");
  });

  test("three made-up people, each with exactly their role's permissions", () => {
    expect(DEMO_ROLES.map((r) => `${PERSONAS[r].switchLabel}: ${PERSONAS[r].name}`)).toEqual(["Owner: Ruth Doyle", "Reception: Joan Walsh", "Therapist: Sarah Byrne"]);
    for (const r of DEMO_ROLES) {
      const me = demoMe(r);
      expect(me.role).toBe(r);
      expect(me.permissions).toEqual(PERMISSIONS.filter((p) => can(r, p)));
      expect(me.strong && !me.limited).toBe(true);
    }
    expect(demoMe("therapist").ownPractitionerId).toBe("101");
  });

  test("/api/staff/me says whoever is chosen", () => {
    const db = seedDb(NOW);
    for (const r of DEMO_ROLES) {
      as(r);
      expect(call(db, "GET", "/api/staff/me").json).toMatchObject({ signedIn: true, name: PERSONAS[r].name, role: r });
    }
  });
});

describe("the sidebar and home page follow the role (the real navFor)", () => {
  const nav = (r: DemoRole) => navLabels(demoMe(r));

  test("Owner: Overview, and every group", () => {
    expect(homeLabel(demoMe("owner"))).toBe("Overview");
    expect(nav("owner")).toEqual(
      expect.arrayContaining(["Overview", "Today › Call messages", "Today › Not invoiced yet", "Payments › Rent statements", "Performance › Numbers › Clinic KPIs", "Performance › Marketing", "Team › People & access", "Team › Timesheets", "Menu › What's new"])
    );
    expect(nav("owner")).not.toContain("Team › Team");
  });

  test("Reception: Front desk; no KPIs, stats, marketing, team or people & access", () => {
    const labels = nav("admin");
    expect(labels[0]).toBe("Front desk");
    expect(labels).toContain("Today › Call messages");
    expect(labels.filter((l) => /^Performance|Team › Team|People & access/.test(l))).toEqual([]);
  });

  test("Therapist: Home and their own pages only", () => {
    expect(nav("therapist")).toEqual(["Home", "Today › Book a patient in", "Payments › Payment for a past appointment", "Team › Timesheets", "Menu › Your sign-in", "Menu › Guides"]);
  });

  test("switching stays on the page when the new role opens it, otherwise goes home", () => {
    expect(pageAfterSwitch("admin", "/dashboard/messages")).toBe("/dashboard/messages");
    expect(pageAfterSwitch("admin", "/dashboard/kpis")).toBe("/dashboard");
    expect(pageAfterSwitch("therapist", "/dashboard/messages")).toBe("/dashboard");
    expect(pageAfterSwitch("therapist", "/dashboard/book")).toBe("/dashboard/book");
    expect(pageAfterSwitch("therapist", "/dashboard/help/start-here")).toBe("/dashboard/help/start-here");
    expect(pageAfterSwitch("owner", "/dashboard")).toBe("/dashboard");
  });
});

describe("the pretend server checks the role on every staff request", () => {
  test("every permission in the table belongs to a real route", () => {
    for (const key of Object.keys(ROUTE_NEEDS)) {
      const [method, path] = key.split(" ");
      expect(routeNeed(method, path.replace(/:[a-z]+/gi, "x")), key).toBe(ROUTE_NEEDS[key]);
    }
    expect(staffRoutes().length).toBeGreaterThanOrEqual(Object.keys(ROUTE_NEEDS).length);
  });

  test("each staff GET: allowed for roles with its permission, refused with production's words for the rest", () => {
    const db = seedDb(NOW);
    const gets = Object.entries(ROUTE_NEEDS).filter(([k]) => k.startsWith("GET ") && !k.includes(":"));
    for (const r of DEMO_ROLES) {
      as(r);
      for (const [key, need] of gets) {
        const res = call(db, "GET", key.slice(4));
        // A new feature's route answers 404 to anyone it isn't visible to, a missing permission included (production's requireFeature).
        const feature = ROUTE_FEATURES[key];
        if (can(r, need) && (!feature || featureVisible(feature, demoMe(r), currentFeatures()[feature]))) expect(res.status, `${r} ${key}`).not.toBe(403);
        else if (feature) expect(res, `${r} ${key}`).toEqual({ status: 404, json: { error: NOT_FOUND } });
        else expect(res, `${r} ${key}`).toEqual({ status: 403, json: { error: NOT_YOUR_ROLE } });
      }
    }
  });

  test("patients' routes need no staff sign-in, whoever the dashboard is set to", () => {
    const db = seedDb(NOW);
    as("therapist");
    expect(call(db, "GET", "/api/appointment-types").status).toBe(200);
    expect(call(db, "GET", "/api/status").status).toBe(200);
  });

  test("a therapist only ever sees, books and charges for their own diary", () => {
    const db = seedDb(NOW);
    as("therapist");
    const list = call(db, "GET", "/api/staff/visit-payments?practitionerId=102").json;
    expect(list).toMatchObject({ anyone: false, practitionerId: "101" });
    expect(list.practitioners.map((p: { name: string }) => p.name)).toEqual(["Sarah Byrne"]);
    const others = call(db, "GET", "/api/practitioners?appointmentTypeId=202&businessId=1&staff=1").json.practitioners;
    expect(others.map((p: { id: string }) => p.id)).toEqual(["101"]);
    expect(call(db, "POST", "/api/admin/phone-booking", { practitionerId: "102", appointmentTypeId: "202", startsAtISO: new Date(NOW + 3 * 86_400_000).toISOString(), channel: "email", patient: {} }).status).toBe(403);
    const elses = db.appointments.find((a) => a.practitioner_id !== "101")!;
    expect(call(db, "POST", "/api/staff/visit-payments", { appointmentId: elses.id, email: "x@example.com", amountMinor: 1000, method: "email" }).status).toBe(403);
    expect(call(db, "POST", "/api/admin/patient-lookup", { q: "Murphy" }).status).toBe(403);
  });

  test("reception can use a voucher at the desk but not refund or cancel one (owners only)", () => {
    const db = seedDb(NOW);
    as("admin");
    const v = db.vouchers.find((x) => x.status === "active")!;
    expect(call(db, "GET", "/api/admin/vouchers").json.canManage).toBe(false);
    expect(call(db, "POST", "/api/admin/vouchers", { id: v.id, action: "refund", amountMinor: 100 }).status).toBe(403);
    expect(call(db, "POST", "/api/admin/vouchers", { id: v.id, action: "cancel" }).status).toBe(403);
    as("owner");
    expect(call(db, "GET", "/api/admin/vouchers").json.canManage).toBe(true);
  });

  test("timesheets: owners see everyone's, the rest only their own", () => {
    const db = seedDb(NOW);
    as("admin");
    const own = call(db, "GET", "/api/staff/timesheets?person=staff_ruth").json;
    expect(own.me.seeAll).toBe(false);
    expect(own.person).toBe(PERSONAS.admin.id);
    expect(own.people.map((p: { name: string }) => p.name)).toEqual(["Joan Walsh"]);
    as("owner");
    expect(call(db, "GET", "/api/staff/timesheets").json.me.seeAll).toBe(true);
  });

  test("reception and owner guides are for those roles only", () => {
    const db = seedDb(NOW);
    as("therapist");
    const groups = call(db, "GET", "/api/staff/guides").json.groups.map((g: { audience: string }) => g.audience);
    expect(groups).not.toContain("admin");
    expect(groups).not.toContain("owner");
    expect(call(db, "GET", "/api/staff/guides/call-messages").status).toBe(403);
    expect(call(db, "GET", "/api/staff/guides/viewing-as").status).toBe(200);
  });
});

describe("call messages", () => {
  test("Open and Done, with the count the sidebar shows; Done names who ticked it, Undo puts it back", () => {
    const db = seedDb(NOW);
    as("admin");
    const open = call(db, "GET", "/api/staff/messages").json;
    expect(open.messages.length).toBeGreaterThanOrEqual(5);
    expect(open.messages.length).toBeLessThanOrEqual(8);
    expect(call(db, "GET", "/api/staff/messages?count=1").json).toEqual({ count: open.openCount });
    const first = open.messages[0];
    expect(call(db, "PATCH", `/api/staff/messages/${first.id}`, { done: true, note: " Rang back, booked Tue " }).status).toBe(200);
    expect(call(db, "GET", "/api/staff/messages?count=1").json.count).toBe(open.openCount - 1);
    const done = call(db, "GET", "/api/staff/messages?status=done").json.messages.find((m: { id: string }) => m.id === first.id);
    expect(done).toMatchObject({ doneByName: "Joan Walsh", note: "Rang back, booked Tue" });
    expect(call(db, "PATCH", `/api/staff/messages/${first.id}`, { done: false }).status).toBe(200);
    expect(call(db, "GET", "/api/staff/messages?count=1").json.count).toBe(open.openCount);
    expect(call(db, "PATCH", `/api/staff/messages/${first.id}`, { done: true, note: "x".repeat(201) }).status).toBe(400);
  });

  test("never therapists", () => {
    const db = seedDb(NOW);
    as("therapist");
    expect(call(db, "GET", "/api/staff/messages?count=1").status).toBe(403);
    expect(call(db, "PATCH", "/api/staff/messages/msg1", { done: true }).status).toBe(403);
    expect(db.messages.find((m) => m.id === "msg1")!.doneAt).toBeNull();
  });
});
