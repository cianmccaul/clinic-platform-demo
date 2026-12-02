/**
 * Rent statements (production's app/api/admin/rent-statements): owners and super admins (kpis:view).
 * GET ?month=YYYY-MM: every therapist's statement for the period.
 * POST { action: "recalculate" | "edit" | "copy-last" | "test" | "send", month, key, … }.
 * Send never sends anything: the email goes to the demo Inbox, with the statement attached, and the statement is frozen.
 */
import { statementEmail } from "@/core/rent-statement";
import { buildStatements, ensureRent, findRow, lastMonthLines, saveEdit, sendStatement, RentError } from "../rent";
import { PERSONAS, currentRole, staffLabel } from "../../roles";
import { audit, nextNum, type Db } from "../db";
import { fail, ok, route } from "../router";

const isMonth = (m: unknown): m is string => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** An email in the demo Inbox with a statement attached (the Inbox draws the PDF when it's opened). */
function deliver(db: Db, now: number, to: string, subject: string, text: string, attachment: { filename: string; month: string; key: string }) {
  const id = `m${nextNum(db)}`;
  db.outbox.unshift({ id, to, subject, text, at: new Date(now).toISOString(), attachment: { filename: attachment.filename, rent: { month: attachment.month, key: attachment.key } } });
  db.outbox = db.outbox.slice(0, 100);
  return id;
}

route("GET", "/api/admin/rent-statements", (db, now, req) => {
  const month = req.url.searchParams.get("month");
  if (!isMonth(month)) return fail(400, { error: "Choose a period." });
  ensureRent(db, now);
  return ok({ data: buildStatements(db, month, now) });
});

route("POST", "/api/admin/rent-statements", (db, now, req) => {
  const b = req.body ?? {};
  if (!isMonth(b.month)) return fail(400, { error: "Choose a period." });
  ensureRent(db, now);
  const by = staffLabel(currentRole());
  try {
    switch (b.action) {
      case "recalculate":
        return ok({ data: buildStatements(db, b.month, now) });
      case "edit": {
        const e = b.edit ?? {};
        const lines = (x: unknown) => (Array.isArray(x) ? x : []).map((l: any) => ({ label: String(l?.label ?? ""), amountMinor: Number(l?.amountMinor), ...(l?.key ? { key: String(l.key) } : {}) })); // eslint-disable-line @typescript-eslint/no-explicit-any
        const po = e.patientsOverride == null ? null : Number(e.patientsOverride);
        if (po != null && !(Number.isInteger(po) && po >= 0 && po <= 5000)) return fail(400, { error: "Patients seen should be a whole number." });
        const edit = saveEdit(db, b.month, String(b.key), { itemised: lines(e.itemised), adjustments: lines(e.adjustments), patientsOverride: po, overrideReason: String(e.overrideReason ?? ""), invoiceDay: typeof e.invoiceDay === "string" && /^\d{4}-\d\d-\d\d$/.test(e.invoiceDay) ? e.invoiceDay : null }, by, now);
        audit(db, now, { actor: "reception", by, action: "rent.edit", note: `${b.month} ${b.key}` });
        return ok({ edit });
      }
      case "copy-last":
        findRow(db, b.month, String(b.key), now);
        return ok({ lines: lastMonthLines(db, b.month, String(b.key)) });
      case "test": {
        const row = findRow(db, b.month, String(b.key), now);
        const to = PERSONAS[currentRole()].email;
        deliver(db, now, to, `[Test copy] ${statementEmail({ name: row.name, month: b.month }).subject}`, `A test copy of ${row.name}'s statement (€${(row.view.calc.totalMinor / 100).toFixed(2)}), as it would go to ${row.email ?? "(no email set)"}. Not sent to them, and not marked as sent.`, { filename: row.filename, month: b.month, key: row.key });
        audit(db, now, { actor: "reception", by, action: "rent.test_send", note: `${b.month} ${b.key}` });
        return ok({ to });
      }
      case "send": {
        const r = sendStatement(db, b.month, String(b.key), by, { resend: !!b.confirmResend, uninvoiced: !!b.confirmUninvoiced }, now, (to, subject, text, a) => deliver(db, now, to, subject, text, a));
        audit(db, now, { actor: "reception", by, action: "rent.send", amountMinor: r.log.totalMinor, note: `${b.month} ${b.key} to ${r.to}` });
        return ok({ total: r.total, to: r.to, outboxId: r.log.outboxId });
      }
      default:
        return fail(400, { error: "That isn't something this page can do." });
    }
  } catch (err) {
    if (err instanceof RentError) return fail(err.status, { error: err.message, ...(err.needs ? { needs: err.needs } : {}) });
    throw err;
  }
});
