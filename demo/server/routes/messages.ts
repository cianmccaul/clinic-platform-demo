/**
 * Call messages (production: /api/staff/messages and /api/staff/messages/[id]). GET ?status=open (default) or
 * ?status=done (the last 90 days), newest first; ?count=1 is how many are open, for the sidebar. PATCH ticks one
 * off ({ done: true, note? }) or puts it back ({ done: false }). Reception, owners and super admins only.
 */
import { currentRole, staffLabel, PERSONAS } from "../../roles";
import { audit } from "../db";
import { fail, ok, route } from "../router";

const KEEP_DONE_DAYS = 90;
const MAX_NOTE = 200;

route(
  "GET",
  "/api/staff/messages",
  (db, now, req) => {
    const open = db.messages.filter((m) => !m.doneAt);
    if (req.url.searchParams.get("count")) return ok({ count: open.length });
    const status = req.url.searchParams.get("status") === "done" ? "done" : "open";
    const since = new Date(now - KEEP_DONE_DAYS * 86_400_000).toISOString();
    const list =
      status === "open"
        ? [...open].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
        : db.messages.filter((m) => m.doneAt && m.doneAt >= since).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
    return ok({ status, messages: list, openCount: open.length });
  },
  "messages:use",
);

route(
  "PATCH",
  "/api/staff/messages/:id",
  (db, now, req) => {
    const m = db.messages.find((x) => x.id === req.params.id);
    if (!m) return fail(404, { error: "That message isn't here any more." });
    const b = req.body ?? {};
    if (typeof b.done !== "boolean") return fail(400, { error: "Invalid request." });
    if (b.note != null && (typeof b.note !== "string" || b.note.length > MAX_NOTE)) return fail(400, { error: `Keep the note under ${MAX_NOTE} characters.` });
    const role = currentRole();
    if (b.done) Object.assign(m, { doneAt: new Date(now).toISOString(), doneByName: PERSONAS[role].name, note: b.note?.trim() || null });
    else Object.assign(m, { doneAt: null, doneByName: null, note: null });
    audit(db, now, { actor: "reception", by: staffLabel(role), action: b.done ? "message.done" : "message.undone", note: m.id });
    return ok({ ok: true });
  },
  "messages:use",
);
