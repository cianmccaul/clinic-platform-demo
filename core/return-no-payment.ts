/**
 * "Return patients book without paying", a switch per therapist (1 Dec 2026: one therapist asked for "new
 * patients pay, returning don't"). Off for everyone by default in production; owners and super admins
 * turn it on per therapist on People & access › Payment rules (lib/payment-rules.ts). The demo starts
 * with it on for one therapist, Lucy Chen, so you can try it.
 *
 * The patient's New / Return answer is trusted (no emailed code, no Cliniko history check).
 * A booking is free only when ALL of these hold, worked out on the server:
 *   - the therapist's switch is on;
 *   - the Cliniko appointment type is a Return type ("Return" or "Follow-up" in its name,
 *     as the booking menu groups them, core/booking-menu.ts);
 *   - the patient didn't answer New.
 * A type that is neither New nor Return (massage, standalone shockwave, craniosacral…)
 * keeps charging, even when it's picked under Return Patient.
 *
 * Abuse guard: at most FREE_BOOKING_CAP future free bookings per email per therapist;
 * past that they pay as normal. Pure, unit-tested in tests/return-no-payment.test.ts.
 */

export const FREE_BOOKING_CAP = 4;

/** A Return type by its Cliniko name: "Osteopathy Return Patients", "…Extended Return", "Scoliosis - Follow-up". */
export const isReturnType = (name: string | null | undefined) => /\bretur(?:n|ning)\b|\bfollow[\s-]?up\b/i.test(name ?? "");

export function bookingIsFree(p: { switchOn: boolean; typeName: string | null | undefined; visit?: string | null; futureFreeBookings?: number }): boolean {
  if (!p.switchOn || !isReturnType(p.typeName) || p.visit === "new") return false;
  return (p.futureFreeBookings ?? 0) < FREE_BOOKING_CAP;
}

/** Staff pages: "No payment: return patient (Lucy's setting)". */
export const noPaymentLabel = (therapistFirstName: string | null | undefined) =>
  `No payment: return patient${therapistFirstName ? ` (${therapistFirstName}'s setting)` : " (therapist's setting)"}`;
