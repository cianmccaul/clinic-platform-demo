/**
 * Return patients book without paying (production's lib/payment-rules.ts and lib/free-booking.ts). Whether a booking
 * is free is decided here, on the server, from the therapist's switch, the appointment type and the patient's New /
 * Return answer: never from anything the page sends. At most FREE_BOOKING_CAP future free bookings per email per
 * therapist; past that, they pay as normal.
 *
 * Demo: the switch starts on for Lucy Chen, so a visitor can try it; owners change it on People & access.
 */
import { bookingIsFree, isReturnType } from "@/core/return-no-payment";
import { FREE_POLICY_SENTENCE } from "@/core/policy";
import { fillTemplate } from "@/core/email-templates";
import { practitionerById, practitionerName, typeById } from "./clinic";
import { audit, norm, sendEmail, type Db } from "./db";
import { appendNote, createAppointment, findOrCreatePatient, isSlotAvailable } from "./diary";
import { factsFor, newRecord, SLOT_TAKEN_MESSAGE } from "./flows";

/** Who has the switch on when a demo clinic is built: Lucy Chen (sports massage). */
export const DEMO_FREE_DEFAULT: Record<string, boolean> = { "103": true };

export const paymentRules = (db: Db): Record<string, boolean> => (db.paymentRules ??= { ...DEMO_FREE_DEFAULT });
export const switchOn = (db: Db, practitionerId: string) => !!paymentRules(db)[String(practitionerId)];

const capKey = (email: string, practitionerId: string) => `${norm(email)}|${practitionerId}`;

/** Future free bookings this email already has with this therapist (still booked, still ahead). */
export function futureFreeBookings(db: Db, email: string, practitionerId: string, now: number): number {
  const ids = (db.freeBookings ??= {})[capKey(email, practitionerId)] ?? [];
  return ids.filter((id) => {
    const b = db.bookings[id];
    return b && b.status === "booked" && Date.parse(b.startsAtISO) > now;
  }).length;
}

/** Is this booking free? The page's own "free" flag, if it sent one, is never read. */
export function isFreeBooking(db: Db, p: { practitionerId: string; appointmentTypeId: string; visit?: string | null; email: string }, now: number): boolean {
  const t = typeById(p.appointmentTypeId);
  if (!t || !isReturnType(t.name) || p.visit === "new") return false;
  const on = switchOn(db, p.practitionerId);
  if (!on) return false;
  return bookingIsFree({ switchOn: on, typeName: t.name, visit: p.visit, futureFreeBookings: futureFreeBookings(db, p.email, p.practitionerId, now) });
}

/** Display hint for the booking pages (/api/practitioners): the switch is on and this is a Return type. */
export const returnNoPaymentHint = (db: Db, practitionerId: string, appointmentTypeId: string) => switchOn(db, practitionerId) && isReturnType(typeById(appointmentTypeId)?.name);

/**
 * Book it straight into the diary, with nothing to pay: the time re-checked, the appointment made once, a booking record
 * marked noPayment, the "nothing to pay online" email, and the cap noted. `by`: who booked it, for a phone booking.
 */
export function bookFree(
  db: Db,
  now: number,
  b: { practitionerId: string; appointmentTypeId: string; startsAtISO: string; visit?: string; patient: { firstName: string; lastName: string; email: string; phone?: string; dateOfBirth?: string } },
  o: { verifiedPatientId?: string; clinikoPatientId?: string; by?: string } = {}
): { appointmentId: string } | { error: string; code: string; status: number } {
  const t = typeById(b.appointmentTypeId);
  const p = practitionerById(b.practitionerId);
  if (!t || !p || !p.offers.includes(t.id)) return { error: "Invalid request.", code: "invalid", status: 400 };
  if (!isSlotAvailable(db, p.id, t.id, b.startsAtISO, now)) return { error: SLOT_TAKEN_MESSAGE, code: "slot_taken", status: 409 };
  const known = o.verifiedPatientId ?? o.clinikoPatientId;
  const patient = (known && db.patients.find((x) => x.id === known)) || findOrCreatePatient(db, now, { ...b.patient, phone: b.patient.phone ?? "" });
  const appt = createAppointment(db, now, {
    patientId: patient.id,
    practitionerId: p.id,
    typeId: t.id,
    startsAt: b.startsAtISO,
    note: o.by ? `Booked by ${o.by} by phone` : `Booked online — nothing to pay (return patient)${b.visit ? `. Patient type: ${b.visit}` : ""}`,
  });
  appendNote(db, appt.id, "Booked with no payment: return patient (the therapist's setting). No card on file for fees.");
  const rec = newRecord(appt, patient, now, o.by ? "cliniko" : "online");
  rec.noPayment = "return-patient";
  db.bookings[appt.id] = rec;
  const key = capKey(patient.email, p.id);
  (db.freeBookings ??= {})[key] = [...(db.freeBookings[key] ?? []), appt.id];
  // The template's own words, then the no-fee sentence (production's email layout adds it last), then the button.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const m = fillTemplate("booked_no_payment", factsFor(rec) as any);
  sendEmail(db, now, patient.email, m.subject, `${m.text}\n\n${FREE_POLICY_SENTENCE}\n\n[${m.button}](/manage)`);
  audit(db, now, { actor: o.by ? "reception" : "patient", by: o.by, action: "booking.free", appointmentId: appt.id, note: `Return patient, nothing to pay (${practitionerName(p.id)}'s setting)` });
  return { appointmentId: appt.id };
}
