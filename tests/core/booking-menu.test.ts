/** The booking menu (core/booking-menu.ts) over the demo clinic's appointment types. */
import { describe, expect, test } from "vitest";
import { buildBookingMenu, kindOnPath, leaves, menuText, nodesAt, pathToType, type MenuType } from "@/core/booking-menu";
import { machinesFor } from "@/core/machines";
import { TYPES } from "@/demo/server/clinic";

const types: MenuType[] = TYPES.map((t) => ({ id: t.id, name: t.name, category: t.category, durationMinutes: t.duration_in_minutes, fullPriceEUR: t.priceEUR }));
const menu = buildBookingMenu(types, [{ name: "Podiatry", url: "https://example.com", site: "our partner clinic" }]);
const labels = (path: string[]) => {
  const node = nodesAt(menu.root, path).at(-1)!;
  return node.kind === "branch" ? node.children.map((c) => c.label) : [];
};

describe("booking menu", () => {
  test("the first page is the areas, then the partner clinic's link", () => {
    expect(menu.root.children.map((c) => `${c.kind}:${c.label}`)).toEqual(["branch:Physiotherapy", "branch:Massage", "link:Podiatry"]);
  });

  test("an area's From price is its cheapest appointment, and is only shown on the first page", () => {
    const [physio, massage] = menu.root.children;
    expect(physio.detail).toBe("From €55");
    expect(massage.detail).toBe("From €70");
    const inner = nodesAt(menu.root, ["physiotherapy", "general-physio", "returning"]).at(-1)!;
    expect(inner.detail).toBe("");
  });

  test("Physiotherapy asks which kind, then New or Return, then lists that patient's appointments in the clinic's order", () => {
    expect(labels(["physiotherapy"])).toEqual(["General Physio", "Pediatric Physio"]);
    expect(labels(["physiotherapy", "general-physio"])).toEqual(["New Patient", "Return Patient"]);
    expect(labels(["physiotherapy", "general-physio", "new"])).toEqual(["Physiotherapy assessment (60mins)", "Running assessment (60mins)"]);
    expect(labels(["physiotherapy", "general-physio", "returning"])).toEqual([
      "Standard appointment (45mins)",
      "Shorter follow-up (30mins)",
      "Physio +/- Shockwave / Laser",
      "Running assessment (60mins)",
      "Club member rate (30mins)",
    ]);
    expect(labels(["physiotherapy", "general-physio", "returning", "physio-shockwave-laser"])).toEqual(["Shockwave", "Laser"]);
  });

  test("Return Patient's new choices (17 Nov): each machine on its own or with physio, 30 or 45 minutes, and the club rate last", () => {
    const base = ["physiotherapy", "general-physio", "returning", "physio-shockwave-laser"];
    expect(labels([...base, "shockwave"])).toEqual(["Shockwave only (15mins)", "Physio + Shockwave (30mins)", "Physio + Shockwave (45mins)"]);
    expect(labels([...base, "laser"])).toEqual(["Laser only (20mins)", "Physio + Laser (30mins)", "Physio + Laser (45mins)"]);
    const club = nodesAt(menu.root, ["physiotherapy", "general-physio", "returning", "club-member-rate-30mins"]).at(-1)!;
    expect(club.kind === "type" && club.type.name).toBe("Club Member Physio - Returning Patient (30 mins)");
    expect(club.detail).toBe("€45");
    // New patients don't see them, and the add-ons on their own don't lower the area's "From" price.
    expect(menuText(nodesAt(menu.root, ["physiotherapy", "general-physio", "new"]).at(-1)!)).not.toMatch(/Shockwave only|Club member/);
    expect(menu.root.children[0].detail).toBe("From €55");
  });

  test("Pediatric Physio is its own tab next to General Physio, asking New / Return like it (December 2026)", () => {
    const kids = nodesAt(menu.root, ["physiotherapy", "pediatric-physio"]).at(-1)!;
    expect(kids.kind === "branch" && kids.question).toBe("Have you been to see us before?");
    // One appointment behind each answer: the answer is the choice itself.
    const [n, r] = kids.kind === "branch" ? kids.children : [];
    expect(n.kind === "type" && [n.patientKind, n.type.id]).toEqual(["new", "215"]);
    expect(r.kind === "type" && [r.patientKind, r.type.id]).toEqual(["returning", "216"]);
    expect(pathToType(menu.root, "216", null)).toEqual(["physiotherapy", "pediatric-physio", "returning"]);
    // Not in General Physio's lists.
    expect(menuText(nodesAt(menu.root, ["physiotherapy", "general-physio"]).at(-1)!)).not.toMatch(/pediatric/i);
  });

  test("a pediatric type saying neither New nor Return is for everyone, with no question", () => {
    const one = { id: "990", name: "Paediatric Physiotherapy", category: "Physiotherapy", durationMinutes: 45, fullPriceEUR: 70 };
    const m = buildBookingMenu([...types.filter((t) => !["215", "216"].includes(t.id)), one]);
    const kids = nodesAt(m.root, ["physiotherapy", "pediatric-physio"]).at(-1)!;
    expect(kids.kind === "type" && kids.type.id).toBe("990");
    expect(m.other).toEqual([]);
  });

  test("every new machine choice reserves its machine, so the one-machine rule still holds", () => {
    for (const id of ["210", "211"]) expect(machinesFor(id)).toEqual(["shockwave"]);
    for (const id of ["212", "213"]) expect(machinesFor(id)).toEqual(["laser"]);
    expect(machinesFor("214")).toEqual([]);
  });

  test("a level with one choice is skipped: Massage goes from New / Return straight to How long?", () => {
    const node = nodesAt(menu.root, ["massage", "new"]).at(-1)!;
    expect(node.kind === "branch" && node.question).toBe("How long?");
    expect(labels(["massage", "new"])).toEqual(["60mins", "90mins"]);
  });

  test("every bookable type is in the menu, with the diary's own price", () => {
    const all = leaves(menu.root);
    for (const t of types) expect(all.some((l) => l.node.type.id === t.id), t.name).toBe(true);
    for (const l of all) expect(l.node.detail).toContain(`€${l.node.type.fullPriceEUR}`);
    expect(menu.other).toEqual([]);
  });

  test("a type the list doesn't mention is never hidden: it shows under Other appointments", () => {
    const extra = { id: "999", name: "Hand Therapy", category: "Physiotherapy", durationMinutes: 30, fullPriceEUR: 60 };
    const m = buildBookingMenu([...types, extra]);
    expect(m.other).toEqual([extra]);
    expect(menuText(m.root)).toContain("Hand Therapy");
  });

  test("the New / Return answer comes from the path taken", () => {
    expect(kindOnPath(menu.root, ["physiotherapy", "general-physio", "returning", "standard-appointment-45mins"])).toBe("returning");
    expect(kindOnPath(menu.root, ["physiotherapy", "general-physio", "new", "running-assessment-60mins"])).toBe("new");
  });

  test("Change reopens the dropdowns an appointment was picked from, preferring the patient's own answer", () => {
    expect(pathToType(menu.root, "205", "returning")).toEqual(["physiotherapy", "general-physio", "returning", "physio-shockwave-laser", "shockwave", "physio-shockwave-45mins"]);
    expect(pathToType(menu.root, "209", "returning")?.slice(0, 3)).toEqual(["physiotherapy", "general-physio", "returning"]);
    expect(pathToType(menu.root, "209", "new")?.slice(0, 3)).toEqual(["physiotherapy", "general-physio", "new"]);
    expect(pathToType(menu.root, "nope", null)).toBeNull();
  });

  test("staff-only types sit in their own group and never in the patients' list", () => {
    const staffOnly = (id: string, name: string) => ({ id, name, category: "Physiotherapy", durationMinutes: 60, fullPriceEUR: 120, notOnline: true });
    const m = buildBookingMenu([...types, staffOnly("300", "Physiotherapy - New Patient"), staffOnly("301", "Director's review - New Patient")]);
    expect(menuText(m.root)).toContain("Phone only (not bookable online)");
    expect(leaves(m.root).filter((l) => l.node.label === "Physiotherapy assessment (60mins)")).toHaveLength(1);
    expect(m.other).toEqual([]);
  });
});
