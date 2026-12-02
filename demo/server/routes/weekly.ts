/**
 * Weekly numbers (production's weekly numbers API and its therapists' route): owners and super admins (kpis:view), and only
 * while the weekly-numbers switch lets you see it (404 otherwise, demo/server/permissions.ts ROUTE_FEATURES).
 * GET ?view=week|month|quarter → { data }, or ?last=1 → last finished week for the Overview's card.
 * POST { action: "recalculate" | "notes" | "settings" }.
 */
import { dublinDay } from "@/core/policy";
import { lastWeek, saveSettings, seedNotes, weeklyPayload, type WeeklyStore } from "../weekly";
import { currentRole, staffLabel } from "../../roles";
import { audit, type Db } from "../db";
import { fail, ok, route } from "../router";

const view = (v: string | null) => (v === "month" || v === "quarter" ? v : "week");
const storeOf = (db: Db, now: number): WeeklyStore => (db.weekly ??= { notes: seedNotes(dublinDay(new Date(now).toISOString())), settings: null });

route("GET", "/api/admin/weekly-numbers", (db, now, req) => {
  if (req.url.searchParams.get("last") === "1") return ok({ data: lastWeek(now) });
  return ok({ data: weeklyPayload(storeOf(db, now), view(req.url.searchParams.get("view")), now) });
});

route("GET", "/api/admin/weekly-numbers/therapists", (db, now, req) => ok({ data: weeklyPayload(storeOf(db, now), view(req.url.searchParams.get("view")), now) }));

route("POST", "/api/admin/weekly-numbers", (db, now, req) => {
  const b = req.body ?? {};
  const store = storeOf(db, now);
  const by = staffLabel(currentRole());
  if (b.action === "recalculate") {
    store.computedAt = new Date(now).toISOString();
    audit(db, now, { actor: "reception", by, action: "weekly.recalculate" });
    return ok({ data: weeklyPayload(store, view(b.view), now) });
  }
  if (b.action === "notes") {
    if (typeof b.week !== "string" || !/^\d{4}-\d\d-\d\d$/.test(b.week)) return fail(400, { error: "Which week?" });
    const reviews = b.reviews == null || b.reviews === "" ? null : Number(b.reviews);
    if (reviews != null && (!Number.isInteger(reviews) || reviews < 0 || reviews > 1000)) return fail(400, { error: "Reviews: a whole number, or leave it empty." });
    store.notes[b.week] = { reviews, bottleneck: String(b.bottleneck ?? "").slice(0, 2000), actions: String(b.actions ?? "").slice(0, 4000), updatedBy: by, updatedAt: new Date(now).toISOString() };
    audit(db, now, { actor: "reception", by, action: "weekly.notes", note: b.week });
    return ok({ ok: true });
  }
  if (b.action === "settings") {
    saveSettings(store, b.settings);
    audit(db, now, { actor: "reception", by, action: "weekly.settings" });
    return ok({ ok: true });
  }
  return fail(400, { error: "That isn't something this page can do." });
});
