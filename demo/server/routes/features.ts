/**
 * What's new (production's app/api/staff/whats-new, core/features.ts): owners and super admins (features:preview).
 * GET: every feature's switch and which ones you've dismissed from the Overview.
 * PATCH { key, state }: switch one. On only for a feature that can open to other roles (`opens`).
 * POST { dismiss }: hide it from your "New for you" card.
 * Demo: the switches are kept in a session cookie (demo/features.ts), so they last as long as the role does.
 */
import { featureInfo, isFeatureKey, switchFeature } from "@/core/features";
import { PERSONAS, currentRole, staffLabel } from "../../roles";
import { currentFeatures, setFeatures } from "../../features";
import { audit } from "../db";
import { fail, ok, route } from "../router";

const dismissed = (db: Parameters<Parameters<typeof route>[2]>[0]) => (db.dismissedFeatures ??= {})[PERSONAS[currentRole()].id] ?? [];

route("GET", "/api/staff/whats-new", (db) => ok({ settings: currentFeatures(), dismissed: dismissed(db) }));

route("PATCH", "/api/staff/whats-new", (db, now, req) => {
  const { key, state } = req.body ?? {};
  if (!isFeatureKey(key)) return fail(400, { error: "Unknown feature." });
  if (!["off", "trying", "on"].includes(state)) return fail(400, { error: "Off, Trying or On?" });
  const all = currentFeatures();
  const next = switchFeature(key, all[key], state, new Date(now).toISOString());
  if ("error" in next) return fail(409, { error: next.error });
  setFeatures({ ...all, [key]: next });
  audit(db, now, { actor: "reception", by: staffLabel(currentRole()), action: "feature.switch", note: `${featureInfo(key).name}: ${next.state}` });
  return ok({ settings: currentFeatures() });
});

route("POST", "/api/staff/whats-new", (db, _now, req) => {
  const key = req.body?.dismiss;
  if (!isFeatureKey(key)) return fail(400, { error: "Unknown feature." });
  const id = PERSONAS[currentRole()].id;
  const list = (db.dismissedFeatures ??= {});
  list[id] = [...new Set([...(list[id] ?? []), key])];
  return ok({ dismissed: list[id] });
});
