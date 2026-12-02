/**
 * Ported from production's tests. The sidebar for each role (core/nav.ts, 17 Nov 2026): exactly the links the role's permissions
 * allow, worked out from core/roles.ts, the same grants the server checks. Each link's permission must be
 * the one its page's StaffGate asks for, so the sidebar can't drift from what the page and its routes allow.
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NAV, bare, currentPlace, dashHref, isCurrentItem, navFor, navLabels } from "../core/nav.ts";
import { PERMISSIONS, can, type Permission, type Role } from "../core/roles.ts";

const root = join(import.meta.dirname, "..");
const perms = (role: Role, off: Permission[] = []) => PERMISSIONS.filter((p) => can(role, p) && !off.includes(p));

// The menu clean-up, 27 Nov 2026: Not invoiced yet under Today with its count, Rent statements under Payments, Numbers
// (Clinic KPIs · Therapist stats · Weekly numbers · Weekly numbers by therapist), Therapist shifts and Timesheets their own
// items, Team hidden, the Clinic group (Stock shop) and What's new under your name. Invoices shows because the demo's Hub
// invoices are on.
const TODAY = [
  "Today › Book a patient in",
  "Today › Appointments › Appointments",
  "Today › Appointments › Machine clashes",
  "Today › Online bookings",
  "Today › Waitlist",
  "Today › Call messages",
  "Today › Not invoiced yet",
];
const RECEPTION_DESK = [...TODAY, "Payments › Payment for a past appointment", "Payments › Invoices", "Payments › Gift vouchers"];
const OWNER = [
  "Overview",
  ...RECEPTION_DESK,
  "Payments › Rent statements",
  "Performance › Numbers › Clinic KPIs",
  "Performance › Numbers › Therapist stats",
  "Performance › Marketing",
  "Team › Tasks",
  "Team › Therapist shifts",
  "Team › Timesheets",
  "Team › People & access",
  "Menu › Your sign-in",
  "Menu › Guides",
  "Menu › What's new",
  "Menu › Emails",
];
const ALL_FEATURES = ["stock-shop", "weekly-numbers", "weekly-numbers-therapists"];

test("therapist: their own pages only; Timesheets only when theirs are switched on", () => {
  const base = ["Home", "Today › Book a patient in", "Payments › Payment for a past appointment", "Menu › Your sign-in", "Menu › Guides"];
  assert.deepEqual(navLabels({ permissions: perms("therapist"), timesheets: false }), base);
  assert.deepEqual(navLabels({ permissions: perms("therapist"), timesheets: true }), [...base.slice(0, 3), "Team › Timesheets", ...base.slice(3)]);
});

test("reception / admin: the front desk; no KPIs, stats, marketing, team or everyone's timesheets", () => {
  const menu = ["Menu › Your sign-in", "Menu › Guides", "Menu › Emails"];
  const v = (off: Permission[], timesheets: boolean) => navLabels({ permissions: perms("admin", off), timesheets, hubInvoices: true });
  assert.deepEqual(v([], false), ["Front desk", ...RECEPTION_DESK, "Team › Tasks", "Team › Therapist shifts", ...menu]);
  assert.deepEqual(v([], true), ["Front desk", ...RECEPTION_DESK, "Team › Tasks", "Team › Therapist shifts", "Team › Timesheets", ...menu]);
  assert.deepEqual(v(["tasks:use"], false), ["Front desk", ...RECEPTION_DESK, "Team › Therapist shifts", ...menu], "Tasks switched off for reception");
});

test("owner and super admin: everything, Overview first", () => {
  for (const role of ["owner", "superadmin"] as const) {
    assert.deepEqual(navLabels({ permissions: perms(role), timesheets: false, hubInvoices: true }), OWNER, role);
    assert.deepEqual(navLabels({ permissions: perms(role), timesheets: true, hubInvoices: true }), OWNER, role);
  }
});

test("Invoices shows only once Hub invoices are on, under Payments, for everyone with bookings:view", () => {
  assert.ok(!navLabels({ permissions: perms("owner"), timesheets: false }).includes("Payments › Invoices"));
  const on = (role: Role) => navLabels({ permissions: perms(role), timesheets: false, hubInvoices: true });
  assert.ok(on("admin").includes("Payments › Invoices"));
  assert.ok(!on("therapist").includes("Payments › Invoices"));
});

test("Team (/people) is off the sidebar but its page keeps its name and permission", () => {
  assert.ok(!navLabels({ permissions: perms("owner"), timesheets: true, hubInvoices: true }).some((l) => l.endsWith("› Team")));
  assert.equal(currentPlace("/dashboard/people")?.link.label, "Team");
});

test("with every feature visible: Numbers gets the Weekly numbers tabs and the Clinic group holds the Stock shop", () => {
  const owner = navLabels({ permissions: perms("owner"), timesheets: true, hubInvoices: true, features: ALL_FEATURES });
  assert.deepEqual(owner.filter((l) => l.startsWith("Performance › Numbers")), [
    "Performance › Numbers › Clinic KPIs",
    "Performance › Numbers › Therapist stats",
    "Performance › Numbers › Weekly numbers",
    "Performance › Numbers › Weekly numbers by therapist",
  ]);
  assert.deepEqual(owner.filter((l) => l.startsWith("Clinic")), ["Clinic › Stock shop › Shop", "Clinic › Stock shop › Due soon", "Clinic › Stock shop › Count", "Clinic › Stock shop › Basket"]);
  // Stock shop On: each role sees its own tabs (stock:flag / receive / manage). Shelf labels stays out of the sidebar.
  const desk = navLabels({ permissions: perms("admin"), timesheets: true, features: ["stock-shop"] }).filter((l) => l.startsWith("Clinic"));
  assert.deepEqual(desk, ["Clinic › Stock shop › Shop", "Clinic › Stock shop › Due soon", "Clinic › Stock shop › Count"]);
  const ther = navLabels({ permissions: perms("therapist"), timesheets: true, features: ["stock-shop"] }).filter((l) => l.startsWith("Clinic"));
  assert.deepEqual(ther, ["Clinic › Stock shop › Shop", "Clinic › Stock shop › Due soon"]);
});

test("a feature's link shows only to people it's visible to (core/features.ts)", async () => {
  const { linkShown } = await import("../core/nav.ts");
  const link = { href: "/dashboard/x", label: "X", need: "bookings:view" as const, feature: "call-list" as const };
  assert.equal(linkShown({ permissions: perms("admin"), timesheets: false })(link), false);
  assert.equal(linkShown({ permissions: perms("admin"), timesheets: false, features: ["win-backs"] })(link), false);
  assert.equal(linkShown({ permissions: perms("admin"), timesheets: false, features: ["call-list"] })(link), true);
});

test("a group with no links left is hidden, and so is an item with no tabs left", () => {
  const { groups } = navFor({ permissions: ["guides:therapist"], timesheets: false });
  assert.deepEqual(groups, []);
  assert.ok(navFor({ permissions: perms("therapist"), timesheets: false }).groups.every((g) => g.items.length && g.items.every((i) => i.links.length)));
});

test("every sidebar link's permission is the one its page's StaffGate asks for (one source of truth)", () => {
  for (const g of NAV)
    for (const item of g.items)
      for (const l of item.links) {
        const file = join(root, "app", l.href, "page.tsx");
        assert.ok(existsSync(file), `${l.href} has no page`);
        const gate = readFileSync(file, "utf8").match(/<StaffGate permission="([^"]+)"/)?.[1];
        assert.equal(l.need, gate, `${l.href}: sidebar says ${l.need}, the page asks for ${gate}`);
      }
});

test("the top bar names the page from its sidebar link, on either address", () => {
  assert.equal(currentPlace("/dashboard/machine-clashes")?.item.label, "Appointments");
  assert.equal(currentPlace("/machine-clashes")?.link.label, "Machine clashes");
  assert.equal(currentPlace("/dashboard/help/start-here")?.link.label, "Guides");
  assert.equal(currentPlace("/dashboard"), null);
  assert.equal(bare("/dashboard"), "/");
});

const ROLES = ["therapist", "admin", "owner", "superadmin"] as const;
const everyHref = (role: Role) => {
  const { home, groups, menu } = navFor({ permissions: perms(role), timesheets: true, hubInvoices: true, features: ALL_FEATURES });
  return [home.href, ...[...groups.flatMap((g) => g.items), ...menu].flatMap((it) => it.links.map((l) => l.href))];
};

test("on the dashboard's own address every sidebar link is the short /x form (no redirect); elsewhere /dashboard/x", () => {
  for (const role of ROLES)
    for (const href of everyHref(role)) {
      const short = dashHref(href, true);
      assert.ok(short.startsWith("/") && !/^\/dashboard(\/|$)/.test(short), `${role}: ${href} → ${short}`);
      assert.equal(`/dashboard${short === "/" ? "" : short}`, href, `${href}: the short form is the same page`);
      assert.equal(dashHref(href, false), href);
    }
  assert.equal(dashHref("/dashboard", true), "/");
  assert.equal(dashHref("/dashboard/help/start-here#step-2", true), "/help/start-here#step-2");
  assert.equal(dashHref("/admin/book", true), "/admin/book", "not a dashboard link: left alone");
  assert.equal(dashHref("/dashboardish", true), "/dashboardish");
});

test("the active sidebar item and tab show on either address, tab pages included", () => {
  for (const role of ROLES) {
    const items = (() => {
      const { groups, menu } = navFor({ permissions: perms(role), timesheets: true, hubInvoices: true, features: ALL_FEATURES });
      return [...groups.flatMap((g) => g.items), ...menu];
    })();
    for (const item of items)
      for (const link of item.links)
        for (const path of [link.href, dashHref(link.href, true)]) {
          // navFor gives copies of NAV's items: the match must not depend on which object it is.
          assert.deepEqual(items.filter((it) => isCurrentItem(path, it)).map((it) => it.label), [item.label], `${role}: ${path}`);
          const tabs = item.links.filter((l) => bare(path) === bare(l.href)).map((l) => l.label);
          assert.deepEqual(tabs, [link.label], `${role}: ${path} tab`);
        }
  }
  const owner = navFor({ permissions: perms("owner"), timesheets: true, hubInvoices: true, features: ALL_FEATURES });
  const find = (label: string) => [...owner.groups.flatMap((g) => g.items), ...owner.menu].find((i) => i.label === label)!;
  for (const [path, label] of [["/machine-clashes", "Appointments"], ["/dashboard/uninvoiced", "Not invoiced yet"], ["/timesheets", "Timesheets"], ["/therapists", "Numbers"], ["/weekly/therapists", "Numbers"], ["/stock/basket", "Stock shop"], ["/help/start-here", "Guides"]] as const)
    assert.ok(isCurrentItem(path, find(label)), `${path} is under ${label}`);
  for (const home of ["/", "/dashboard"]) assert.ok(![...owner.groups.flatMap((g) => g.items), ...owner.menu].some((i) => isCurrentItem(home, i)), `${home}: only Home`);
});

test("no dashboard link is written as a raw <a href=\"/dashboard…\">: they go through DashLink, DashA or useDashHref", () => {
  const files = (dir: string): string[] =>
    readdirSync(join(root, dir)).flatMap((f) => {
      const rel = join(dir, f);
      return statSync(join(root, rel)).isDirectory() ? (f === "api" ? [] : files(rel)) : /\.tsx$/.test(f) ? [rel] : [];
    });
  const raw = [...files("app"), ...files("components")].flatMap((f) =>
    [...readFileSync(join(root, f), "utf8").matchAll(/<a\s[^>]*href=(?:"|\{[^}]*["`])\/dashboard[^>]*>/g)].map((m) => `${f}: ${m[0]}`)
  );
  assert.deepEqual(raw, []);
});
