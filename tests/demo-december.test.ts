/**
 * The December update, through the demo server's API, as each role: the feature switches and What's new, rent
 * statements, weekly numbers, the stock shop, return patients booking without paying, and timesheets (clock in and out,
 * future days).
 */
import { afterEach, describe, expect, test } from "vitest";
import type { Db } from "@/demo/server/db";
import { dispatch, NOT_FOUND } from "@/demo/server/router";
import { seedDb } from "@/demo/server/seed";
import { availableTimes } from "@/demo/server/diary";
import { resetDemoRole, setDemoRole, demoMe, type DemoRole } from "@/demo/roles";
import { DEMO_FEATURE_DEFAULTS, currentFeatures, parseFeatures, resetFeatures, serialiseFeatures, setFeatures } from "@/demo/features";
import { allSettings } from "@/core/features";
import { navLabels } from "@/core/nav";
import { FREE_BOOKING_CAP } from "@/core/return-no-payment";
import { renderRentStatementPdf } from "@/lib/rent-pdf";
import { cdnrPct, goldBadge, targetBand, CLINIC_COLUMNS } from "@/core/weekly-numbers";
import "@/demo/server/routes";

const NOW = Date.parse("2026-11-10T09:15:00Z"); // a Tuesday

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function call(db: Db, method: string, path: string, body?: unknown, now = NOW): { status: number; json: any } {
  const res = dispatch(db, now, method, new URL(path, "http://demo.local"), body);
  if (!res) throw new Error(`no route for ${method} ${path}`);
  return { status: res.status ?? 200, json: res.json };
}
const as = (role: DemoRole) => setDemoRole(role);
const turn = (key: string, state: "off" | "trying" | "on") => setFeatures({ ...currentFeatures(), [key]: { state } });
afterEach(() => {
  resetDemoRole();
  resetFeatures();
});

describe("feature switches and What's new", () => {
  test("the demo starts with Stock shop and the Weekly numbers on Trying, everything else Off; the cookie round-trips", () => {
    const s = parseFeatures(undefined);
    expect(Object.entries(s).filter(([, v]) => v.state !== "off").map(([k]) => k)).toEqual(Object.keys(DEMO_FEATURE_DEFAULTS));
    expect(parseFeatures(serialiseFeatures(allSettings({ "stock-shop": { state: "on" } })))["stock-shop"].state).toBe("on");
    expect(parseFeatures("%7Bnot json")["stock-shop"].state).toBe("trying");
    expect(parseFeatures(encodeURIComponent(JSON.stringify({ "stock-shop": { state: "sideways" } })))["stock-shop"].state).toBe("off");
  });

  test("Trying: owners only. On: Stock shop opens to reception and therapists, each with their own tabs", () => {
    const stock = (r: DemoRole) => navLabels(demoMe(r)).filter((l) => l.startsWith("Clinic"));
    expect(stock("owner")).toHaveLength(5);
    expect(stock("owner")).toContain("Clinic › Reception TV");
    expect(stock("admin")).toEqual([]);
    expect(stock("therapist")).toEqual([]);
    as("owner");
    const db = seedDb(NOW);
    const r = call(db, "PATCH", "/api/staff/whats-new", { key: "stock-shop", state: "on" });
    expect(r.json.settings["stock-shop"]).toMatchObject({ state: "on" });
    expect(stock("admin")).toEqual(["Clinic › Stock shop › Shop", "Clinic › Stock shop › Due soon", "Clinic › Stock shop › Count"]);
    expect(stock("therapist")).toEqual(["Clinic › Stock shop › Shop", "Clinic › Stock shop › Due soon"]);
    expect(db.audit[0]).toMatchObject({ action: "feature.switch", note: "Stock shop: on" });
  });

  test("On is refused for a feature that can't open to other roles; only owners reach What's new", () => {
    const db = seedDb(NOW);
    expect(call(db, "PATCH", "/api/staff/whats-new", { key: "weekly-numbers", state: "on" })).toMatchObject({ status: 409 });
    expect(call(db, "PATCH", "/api/staff/whats-new", { key: "nope", state: "on" }).status).toBe(400);
    expect(call(db, "PATCH", "/api/staff/whats-new", { key: "call-list", state: "trying" }).json.settings["call-list"].since).toBeTruthy();
    as("admin");
    expect(call(db, "GET", "/api/staff/whats-new").status).toBe(403);
  });

  test("a feature that's off: its routes answer 404, to owners too, as if they didn't exist", () => {
    const db = seedDb(NOW);
    turn("stock-shop", "off");
    turn("weekly-numbers", "off");
    expect(call(db, "GET", "/api/staff/stock")).toEqual({ status: 404, json: { error: NOT_FOUND } });
    expect(call(db, "GET", "/api/admin/weekly-numbers?view=week").status).toBe(404);
    turn("stock-shop", "trying");
    expect(call(db, "GET", "/api/staff/stock").status).toBe(200);
    as("admin");
    expect(call(db, "GET", "/api/staff/stock").status).toBe(404);
  });

  test("New for you: dismissing is remembered per person", () => {
    const db = seedDb(NOW);
    expect(call(db, "POST", "/api/staff/whats-new", { dismiss: "stock-shop" }).json.dismissed).toEqual(["stock-shop"]);
    expect(call(db, "GET", "/api/staff/whats-new").json.dismissed).toEqual(["stock-shop"]);
  });
});

describe("rent statements", () => {
  const MONTH = "2026-10"; // 29 Sep – 28 Oct: the period just ended on 10 Nov

  test("one row per therapist, with the right model; a statement for everyone but the clinic director; owners only", () => {
    const db = seedDb(NOW);
    const d = call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).json.data;
    expect(d.rows.map((r: { name: string; view: { calc: { rentModel: string } } }) => `${r.name}: ${r.view.calc.rentModel}`)).toEqual([
      "Eoin Brady – Acupuncture: fixed_amount",
      "Fiona Keane – Pilates: room_rental",
      "Lucy Chen: fixed_percentage",
      "Mark Ryan: hybrid_complex",
      "Sarah Byrne: variable_capacity",
      "Tom Hayes: variable_capacity",
      "Clare Morgan: fixed_amount",
    ]);
    expect(d.rows.at(-1).noStatement).toBe(true);
    const fiona = d.rows.find((r: { key: string }) => r.key === "name:fiona-keane");
    expect(fiona.lines.length).toBeGreaterThan(3);
    expect(fiona.lines[0]).toMatchObject({ source: "cliniko", amountMinor: 9000 });
    expect(d.rows.find((r: { key: string }) => r.key === "104").uninvoiced.length).toBe(3);
    as("admin");
    expect(call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).status).toBe(403);
  });

  test("last period's statements were already sent; Lucy's has a credit typed in, so it reads Edited", () => {
    const db = seedDb(NOW);
    const prev = call(db, "GET", "/api/admin/rent-statements?month=2026-09").json.data;
    expect(prev.rows.filter((r: { status: string }) => r.status === "sent")).toHaveLength(6);
    const lucy = call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).json.data.rows.find((r: { key: string }) => r.key === "103");
    expect(lucy.status).toBe("edited");
    expect(lucy.view.calc.adjustmentsMinor).toBe(-4000);
  });

  test("Send asks twice when visits aren't invoiced, puts the email in the Inbox with the PDF, and freezes it", () => {
    const db = seedDb(NOW);
    const first = call(db, "POST", "/api/admin/rent-statements", { action: "send", month: MONTH, key: "104" });
    expect(first).toMatchObject({ status: 409, json: { needs: "uninvoiced" } });
    expect(first.json.error).toMatch(/3 appointments aren't invoiced yet\. Send anyway\?/);
    const sent = call(db, "POST", "/api/admin/rent-statements", { action: "send", month: MONTH, key: "104", confirmUninvoiced: true });
    expect(sent.status).toBe(200);
    const mail = db.outbox.find((m) => m.id === sent.json.outboxId)!;
    expect(mail).toMatchObject({ to: "tom@northbank.example", subject: "Your Northbank statement for October 2026", attachment: { filename: "Tom Hayes_October_2026.pdf", rent: { month: MONTH, key: "104" } } });
    const row = call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).json.data.rows.find((r: { key: string }) => r.key === "104");
    expect(row.status).toBe("sent");
    expect(row.sent.sends[0].totalMinor).toBe(row.view.calc.totalMinor);
    // Sending again needs its own yes.
    expect(call(db, "POST", "/api/admin/rent-statements", { action: "send", month: MONTH, key: "104", confirmUninvoiced: true }).json.needs).toBe("resend");
    // An edit after sending: the sent one stays as it was, and the row says it's changed.
    call(db, "POST", "/api/admin/rent-statements", { action: "edit", month: MONTH, key: "104", edit: { itemised: [], adjustments: [{ label: "Locker", amountMinor: 1500 }], patientsOverride: null, overrideReason: "" } });
    const after = call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).json.data.rows.find((r: { key: string }) => r.key === "104");
    expect(after.changedSinceSent).toBe(true);
    expect(after.view.calc.totalMinor).toBe(row.view.calc.totalMinor + 1500);
    expect(after.sent.view.calc.totalMinor).toBe(row.view.calc.totalMinor);
  });

  test("an edit is checked: a patient count needs a reason; itemised lines can't be negative", () => {
    const db = seedDb(NOW);
    const edit = (e: object) => call(db, "POST", "/api/admin/rent-statements", { action: "edit", month: MONTH, key: "101", edit: { itemised: [], adjustments: [], patientsOverride: null, overrideReason: "", ...e } });
    expect(edit({ patientsOverride: 90 }).json.error).toMatch(/Say why/);
    expect(edit({ itemised: [{ label: "x", amountMinor: -5 }] }).json.error).toMatch(/negative/);
    expect(edit({ patientsOverride: 90, overrideReason: "Two weeks' leave" }).status).toBe(200);
  });

  test("the statement draws as a real PDF", async () => {
    const db = seedDb(NOW);
    const row = call(db, "GET", `/api/admin/rent-statements?month=${MONTH}`).json.data.rows.find((r: { key: string }) => r.key === "102");
    const bytes = await renderRentStatementPdf(row.view);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(3000);
  });
});

describe("weekly numbers", () => {
  test("16 weeks and more, coloured against the targets: mostly between, some met, and red weeks", () => {
    const db = seedDb(NOW);
    const d = call(db, "GET", "/api/admin/weekly-numbers?view=week").json.data;
    expect(d.periods.length).toBeGreaterThanOrEqual(16);
    const bands = d.periods.filter((p: { complete: boolean }) => p.complete).flatMap((p: { clinic: Record<string, number> }) => CLINIC_COLUMNS.filter((c) => c.key !== "reviews").map((c) => targetBand(p.clinic[c.key], d.settings.targets[c.key], c.lowerBetter)));
    for (const b of ["met", "between", "below"]) expect(bands).toContain(b);
    // The storm week: far fewer new patients than any ordinary week.
    const ias = d.periods.filter((p: { complete: boolean }) => p.complete).map((p: { clinic: { ias: number } }) => p.clinic.ias);
    expect(Math.min(...ias)).toBeLessThan(d.settings.targets.ias.baseline);
    const seen = d.periods.filter((p: { complete: boolean }) => p.complete).map((p: { clinic: { seen: number } }) => p.clinic.seen);
    expect(Math.min(...seen)).toBeLessThan(d.settings.targets.seen.baseline * 0.7);
  });

  test("Mark has a follow-up problem: his CDNR is below the gold standard over the last 8 weeks", () => {
    const db = seedDb(NOW);
    const d = call(db, "GET", "/api/admin/weekly-numbers/therapists?view=month").json.data;
    const months = d.periods.filter((p: { complete: boolean }) => p.complete);
    const mark = months[0].therapists["102"];
    expect(goldBadge("cdnr", cdnrPct(mark))).toBe("below");
    expect(goldBadge("pva", mark.pva.value)).toBe("below");
    const sarah = months[0].therapists["101"];
    expect(goldBadge("cdnr", cdnrPct(sarah))).not.toBe("below");
  });

  test("the notes form saves per week; settings are made safe; the Overview's card reads last week", () => {
    const db = seedDb(NOW);
    const week = call(db, "GET", "/api/admin/weekly-numbers?view=week").json.data.periods[1].period.key;
    expect(call(db, "POST", "/api/admin/weekly-numbers", { action: "notes", week, reviews: 3, bottleneck: "Saturday gaps", actions: "Open two slots" }).status).toBe(200);
    expect(call(db, "GET", "/api/admin/weekly-numbers?view=week").json.data.notes[week]).toMatchObject({ reviews: 3, bottleneck: "Saturday gaps", updatedBy: "Ruth Doyle (Owner)" });
    expect(call(db, "POST", "/api/admin/weekly-numbers", { action: "notes", week, reviews: -1 }).status).toBe(400);
    call(db, "POST", "/api/admin/weekly-numbers", { action: "settings", settings: { targets: { ias: { target: 30 } }, iaPatterns: ["(bad"] } });
    const s = call(db, "GET", "/api/admin/weekly-numbers?view=week").json.data.settings;
    expect(s.targets.ias.target).toBe(30);
    expect(s.iaPatterns).toEqual(["^1\\.", "new patient"]);
    expect(call(db, "GET", "/api/admin/weekly-numbers?last=1").json.data.period.kind).toBe("week");
  });
});

describe("the stock shop", () => {
  const on = () => turn("stock-shop", "on");

  test("30 made-up supplies; prices and supplier links reach owners only", () => {
    on();
    const db = seedDb(NOW);
    const owner = call(db, "GET", "/api/staff/stock").json;
    expect(owner.role).toBe("owner");
    expect(owner.items).toHaveLength(30);
    expect(owner.items.some((i: { priceCents?: number }) => i.priceCents)).toBe(true);
    expect(owner.suppliers.map((s: { hostname: string }) => s.hostname).every((h: string) => h.endsWith(".example"))).toBe(true);
    for (const r of ["admin", "therapist"] as const) {
      as(r);
      const j = call(db, "GET", "/api/staff/stock").json;
      expect(j.role).toBe(r === "admin" ? "reception" : "therapist");
      const text = JSON.stringify(j);
      for (const leak of ["priceCents", "productUrl", "vatRate", "suppliers", "sku"]) expect(text, `${r}: ${leak}`).not.toContain(leak);
    }
  });

  test("some running low, two out, three never counted", () => {
    on();
    const items = call(seedDb(NOW), "GET", "/api/staff/stock").json.items as { flag: { kind: string } | null; lastCount: unknown }[];
    expect(items.filter((i) => i.flag?.kind === "low_tap").length).toBeGreaterThanOrEqual(3);
    expect(items.filter((i) => i.flag?.kind === "out_tap")).toHaveLength(2);
    expect(items.filter((i) => !i.lastCount)).toHaveLength(3);
  });

  test("a therapist's tap folds into an open flag; Undo takes it back; a delivery answers the flag", () => {
    on();
    const db = seedDb(NOW);
    as("therapist");
    const first = call(db, "POST", "/api/staff/stock/flag", { itemId: "st05", kind: "low_tap" }).json;
    expect(first.foldsInto).toBeNull();
    call(db, "POST", "/api/staff/stock/flag", { eventId: first.id, left: "1" });
    as("admin");
    const second = call(db, "POST", "/api/staff/stock/flag", { itemId: "st05", kind: "low_tap" }).json;
    expect(second.foldsInto).toBe(first.id);
    let item = call(db, "GET", "/api/staff/stock/st05").json.item;
    expect(item.flag).toMatchObject({ by: "Sarah Byrne", left: "1", more: 1 });
    expect(call(db, "POST", "/api/staff/stock/undo", { eventId: first.id }).status).toBe(403);
    call(db, "POST", "/api/staff/stock/delivery", { itemId: "st05", qty: 2, part: false });
    item = call(db, "GET", "/api/staff/stock/st05").json.item;
    expect(item.flag).toBeNull();
    expect(item.deliveredSinceCount).toBe(2);
  });

  test("a count is saved item by item; only big differences come back; therapists can't count", () => {
    on();
    const db = seedDb(NOW);
    as("admin");
    const items = call(db, "GET", "/api/staff/stock").json.items as { id: string; lastCount: { qty: number } | null; deliveredSinceCount: number }[];
    const a = items.find((i) => i.lastCount && !i.deliveredSinceCount)!;
    const b = items.filter((i) => i.lastCount && !i.deliveredSinceCount)[1];
    const s = call(db, "POST", "/api/staff/stock/count", { action: "start", itemIds: [a.id, b.id] }).json;
    call(db, "POST", "/api/staff/stock/count", { action: "save", sessionId: s.id, itemId: a.id, qty: a.lastCount!.qty });
    call(db, "POST", "/api/staff/stock/count", { action: "save", sessionId: s.id, itemId: b.id, qty: 0 });
    const diffs = call(db, "POST", "/api/staff/stock/count", { action: "finish", sessionId: s.id }).json.differences;
    expect(diffs.map((d: { itemId: string }) => d.itemId)).toEqual([b.id]);
    as("therapist");
    // Someone who can see the shop but asks for more than their role allows is told so (December 2026: 403, not 404).
    expect(call(db, "POST", "/api/staff/stock/count", { action: "start", itemIds: [a.id] }).status).toBe(403);
  });

  test("Paste link reads a sample supplier page, then the item is added with its picture; owners only", () => {
    on();
    const db = seedDb(NOW);
    const got = call(db, "POST", "/api/staff/stock/import", { url: "https://medstock.example/product/disposable-headrest-covers/" }).json;
    expect(got).toMatchObject({ simulated: true, preview: "/stock/pillow.webp", draft: { name: "Disposable Headrest Covers, pack of 100", priceCents: 1840, packUnits: 100 } });
    const add = call(db, "POST", "/api/staff/stock", { name: got.draft.name, productUrl: got.draft.productUrl, packUnits: 100, packChecked: true, priceCents: 1840, vatBasis: "inc", imageUrl: got.draft.imageUrl, category: "Couch & linen", baseUnit: "cover" });
    expect(add.status).toBe(200);
    const item = call(db, "GET", `/api/staff/stock/${add.json.id}`).json.item;
    expect(item).toMatchObject({ imageUrl: "/stock/pillow.webp", supplierName: "MedStock", imageCredit: "drawn for the demo" });
    expect(call(db, "POST", "/api/staff/stock", { name: "x", packUnits: 1, vatBasis: "inc" }).json.error).toMatch(/pack size/);
    as("admin");
    expect(call(db, "POST", "/api/staff/stock/import", { url: "https://x.example" }).status).toBe(403);
  });
});

describe("return patients book without paying", () => {
  const T = (db: Db, pid = "103", type = "204") => availableTimes(db, pid, type, "2026-11-11", "2026-11-28", NOW)[0];
  const patient = (email: string) => ({ firstName: "Test", lastName: "Patient", email, phone: "087 555 0000", dateOfBirth: "1990-01-01" });
  const book = (db: Db, email: string, o: { pid?: string; type?: string; visit?: string } = {}) =>
    call(db, "POST", "/api/checkout", { practitionerId: o.pid ?? "103", appointmentTypeId: o.type ?? "204", businessId: "1", startsAtISO: T(db, o.pid, o.type), visit: o.visit ?? "return", patient: patient(email), free: true });

  test("Lucy's return patient: booked at once, nothing charged, the no-payment email; the page is told so", () => {
    const db = seedDb(NOW);
    expect(call(db, "GET", "/api/practitioners?appointmentTypeId=204&businessId=1").json.practitioners.find((p: { id: string }) => p.id === "103").returnNoPayment).toBe(true);
    const payments = db.payments.length;
    const r = book(db, "free@example.com");
    expect(r.json).toMatchObject({ booked: true, url: "/booking/confirmed?booked=1&nopay=1" });
    expect(db.payments.length).toBe(payments);
    expect(db.bookings[r.json.appointmentId].noPayment).toBe("return-patient");
    const mail = db.outbox[0];
    expect(mail.subject).toMatch(/^Booked: Sports Massage/);
    expect(mail.text).toMatch(/There's nothing to pay online for this appointment\./);
    expect(mail.text).toMatch(/Nothing to pay online\. Please give us 24 hours' notice/);
  });

  test("a New patient pays; another therapist's return patient pays; a type that's neither pays", () => {
    const db = seedDb(NOW);
    expect(book(db, "n@example.com", { visit: "new", type: "203" }).json.url).toMatch(/demo-checkout/);
    expect(book(db, "s@example.com", { pid: "101", type: "202" }).json.url).toMatch(/demo-checkout/);
    expect(book(db, "x@example.com", { type: "208" }).json.url).toMatch(/demo-checkout/);
  });

  test(`at most ${FREE_BOOKING_CAP} future free bookings per email per therapist; the check says so before the review`, () => {
    const db = seedDb(NOW);
    for (let i = 0; i < FREE_BOOKING_CAP; i++) expect(book(db, "many@example.com").json.booked).toBe(true);
    expect(call(db, "POST", "/api/free-booking-check", { practitionerId: "103", appointmentTypeId: "204", email: "many@example.com", visit: "return" }).json.free).toBe(false);
    expect(book(db, "many@example.com").json.url).toMatch(/demo-checkout/);
  });

  test("reception books a return patient by phone with no link; it's on Online bookings, never owed; cancelling charges nothing", () => {
    const db = seedDb(NOW);
    as("admin");
    const r = call(db, "POST", "/api/admin/phone-booking", { practitionerId: "103", appointmentTypeId: "204", businessId: "1", startsAtISO: T(db), visit: "return", patient: patient("phone@example.com"), channel: "email" });
    expect(r.json).toMatchObject({ booked: true });
    const rec = db.bookings[r.json.appointmentId];
    expect(rec.noPayment).toBe("return-patient");
    const row = call(db, "GET", `/api/admin/bookings?date=${rec.startsAtISO.slice(0, 10)}`).json.bookings.find((b: { appointmentId: string }) => b.appointmentId === rec.appointmentId);
    expect(row).toMatchObject({ noPaymentLabel: "No payment: return patient (Lucy's setting)", owedMinor: 0 });
    const payments = db.payments.length;
    expect(call(db, "POST", "/api/admin/action", { appointmentId: rec.appointmentId, action: "cancel_keep" }).status).toBe(200);
    expect(rec.status).toBe("cancelled");
    expect(db.payments.length).toBe(payments);
    expect(db.outbox[0].text).toMatch(/nothing to refund/);
  });

  test("the switch per therapist: owners only, and switching off makes everyone pay again", () => {
    const db = seedDb(NOW);
    expect(call(db, "GET", "/api/admin/payment-rules").json.practitioners.filter((p: { returnNoPayment: boolean }) => p.returnNoPayment).map((p: { name: string }) => p.name)).toEqual(["Lucy Chen"]);
    call(db, "POST", "/api/admin/payment-rules", { practitionerId: "103", returnNoPayment: false });
    expect(book(db, "off@example.com").json.url).toMatch(/demo-checkout/);
    as("admin");
    expect(call(db, "POST", "/api/admin/payment-rules", { practitionerId: "103", returnNoPayment: true }).status).toBe(403);
  });
});

describe("timesheets", () => {
  test("clock in and out (the top bar's button); a second clock-in is refused", () => {
    const db = seedDb(NOW);
    as("therapist");
    expect(call(db, "POST", "/api/staff/timesheets/clock", { action: "in" }).json.message).toBe("Clocked in.");
    expect(call(db, "POST", "/api/staff/timesheets/clock", { action: "in" }).status).toBe(409);
    expect(call(db, "GET", "/api/staff/timesheets?from=2026-11-10&to=2026-11-10").json.open).toMatchObject({ day: "2026-11-10", startMin: 555 });
    expect(call(db, "POST", "/api/staff/timesheets/clock", { action: "out" }, NOW + 3 * 3_600_000).json.message).toBe("Clocked out.");
    expect(call(db, "GET", "/api/staff/timesheets?from=2026-11-10&to=2026-11-10").json.open).toBeNull();
  });

  test("a planned day next week is accepted; someone else's timesheet is owners only", () => {
    const db = seedDb(NOW);
    as("admin");
    expect(call(db, "POST", "/api/staff/timesheets", { type: "worked", day: "2026-11-19", start: "09:00", end: "17:00", breakMin: 30 }).status).toBe(200);
    expect(call(db, "POST", "/api/staff/timesheets", { person: "staff_sarah", type: "worked", day: "2026-11-19", start: "09:00", end: "17:00" }).status).toBe(403);
    as("owner");
    expect(call(db, "POST", "/api/staff/timesheets", { person: "staff_sarah", type: "worked", day: "2026-11-19", start: "09:00", end: "17:00" }).status).toBe(200);
  });
});
