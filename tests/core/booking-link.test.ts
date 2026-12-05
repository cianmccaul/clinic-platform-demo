/** Booking links (core/booking-link.ts) over the demo clinic's appointment types. */
import { describe, expect, test } from "vitest";
import { buildBookingMenu, type MenuType } from "@/core/booking-menu";
import { bookingLinkFor, patientParam, resolveBookingLink } from "@/core/booking-link";
import { TYPES } from "@/demo/server/clinic";

const types: MenuType[] = TYPES.map((t) => ({ id: t.id, name: t.name, category: t.category, durationMinutes: t.duration_in_minutes, fullPriceEUR: t.priceEUR }));
const ROOT = buildBookingMenu(types, [{ name: "Podiatry", url: "https://example.com", site: "our partner clinic" }]).root;
const go = (q: string) => resolveBookingLink(new URLSearchParams(q), ROOT);

describe("booking links", () => {
  test("a diary-style link, with only the start swapped, opens the pediatric type with its therapist", () => {
    const r = go("business_id=1&practitioner_id=106&appointment_type_id=215");
    expect(r?.type?.id).toBe("215");
    expect(r?.practitionerId).toBe("106");
    expect(r?.kind).toBe("new");
    expect(r?.menu.slice(0, 2)).toEqual(["physiotherapy", "pediatric-physio"]);
  });

  test("short names work too: ?type= and ?practitioner=", () => {
    const r = go("type=216&practitioner=42");
    expect(r?.type?.id).toBe("216");
    expect(r?.kind).toBe("returning");
    expect(r?.practitionerId).toBe("42");
  });

  test("?treatment= opens a tab; with &patient= it chooses the appointment", () => {
    expect(go("treatment=pediatric-physio")).toEqual({ menu: ["physiotherapy", "pediatric-physio"], type: null, kind: null, practitionerId: null });
    expect(go("treatment=pediatric-physio&patient=new")?.type?.id).toBe("215");
    expect(go("treatment=pediatric-physio&patient=return")?.type?.id).toBe("216");
    expect(go("treatment=Physiotherapy/Pediatric-Physio&patient=returning")?.type?.id).toBe("216");
    // A whole area, and a New / Return level with several choices: dropdowns opened, nothing chosen.
    expect(go("treatment=massage")?.menu).toEqual(["massage"]);
    const gp = go("treatment=general-physio&patient=new");
    expect(gp?.type).toBeNull();
    expect(gp?.kind).toBe("new");
    expect(gp?.menu).toEqual(["physiotherapy", "general-physio", "new"]);
  });

  test("anything that doesn't match is ignored (normal menu, no error)", () => {
    expect(go("")).toBeNull();
    expect(go("appointment_type_id=999")).toBeNull();
    expect(go("treatment=nope")).toBeNull();
    expect(go("treatment=podiatry")).toBeNull(); // the partner clinic's link isn't opened
    expect(go("practitioner_id=106")).toBeNull(); // a therapist alone isn't enough
    // A bad type id falls back to the treatment.
    expect(go("appointment_type_id=999&treatment=pediatric-physio&patient=new")?.type?.id).toBe("215");
    expect(patientParam("maybe")).toBeNull();
  });

  test("bookingLinkFor builds the diary-style link", () => {
    expect(bookingLinkFor("https://northbank.example/", "215", "106")).toBe("https://northbank.example/?appointment_type_id=215&practitioner_id=106");
  });
});
