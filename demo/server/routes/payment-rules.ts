/**
 * Payment rules per therapist (production's app/api/admin/payment-rules): owners and super admins (staff:manage).
 * GET → { practitioners: [{ id, name, returnNoPayment }] }; POST { practitionerId, returnNoPayment } switches one.
 */
import { PRACTITIONERS, practitionerName } from "../clinic";
import { paymentRules } from "../free-booking";
import { currentRole, staffLabel } from "../../roles";
import { audit } from "../db";
import { fail, ok, route } from "../router";

route("GET", "/api/admin/payment-rules", (db) => ok({ practitioners: PRACTITIONERS.map((p) => ({ id: p.id, name: practitionerName(p.id), returnNoPayment: !!paymentRules(db)[p.id] })) }));

route("POST", "/api/admin/payment-rules", (db, now, req) => {
  const id = String(req.body?.practitionerId ?? "");
  if (!PRACTITIONERS.some((p) => p.id === id) || typeof req.body?.returnNoPayment !== "boolean") return fail(400, { error: "Invalid request." });
  paymentRules(db)[id] = req.body.returnNoPayment;
  audit(db, now, { actor: "reception", by: staffLabel(currentRole()), action: req.body.returnNoPayment ? "payment_rule.return_free_on" : "payment_rule.return_free_off", note: practitionerName(id) });
  return ok({ ok: true, returnNoPayment: !!paymentRules(db)[id] });
});
