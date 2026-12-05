/**
 * The reception TV's routes (production's app/api/staff/tv, app/api/staff/tv/upload, app/api/tv/feed and
 * app/api/tv/remote).
 *
 * Clinic › Reception TV, behind the reception-tv switch: owners and super admins, 404 to everyone else
 * (demo/server/permissions.ts ROUTE_FEATURES).
 *   GET /api/staff/tv: slides, settings, screens, and the online appointment types for "Next free".
 *   GET /api/staff/tv?states=1: only what each screen is showing right now (the remote, asked every second), and it wakes the TVs up.
 *   POST /api/staff/tv { action }: settings · slide · order · delete · screen-add · screen-revoke · reload · remote.
 *   PUT /api/staff/tv/upload: a picture as a slide (the file is the body, its name in X-Filename).
 *
 * The TV itself, with its screen key (?k=), or an owner's Preview (?preview=1, the switch's own check):
 *   GET /api/tv/feed: what the TV shows (core/tv.ts publicFeed: a whitelist, nothing about patients or money).
 *   GET /api/tv/remote: the TV says what it's showing and gets the latest command.
 */
import { featureVisible } from "@/core/features";
import { currentRole, demoMe, PERSONAS } from "../../roles";
import { currentFeatures } from "../../features";
import type { Db } from "../db";
import { NOT_FOUND, fail, ok, route, type Handler, type Res } from "../router";
import {
  TvError, addImage, buildFeed, createScreen, deleteSlide, getSettings, listScreens, listSlides, onlineTypes, reloadScreens, reorder, revokeScreen, saveSettings,
  screenForKey, updateSlide,
} from "../tv";
import { FAST_MS, IDLE_MS, isRemoteCommand, latestCommand, reportState, screenIdForKey, screenStates, sendCommand, wakeScreens } from "../tv-remote";
import { isUpload } from "../upload";

const actor = () => {
  const p = PERSONAS[currentRole()];
  return { id: p.id, name: p.name };
};
/** Production's tvFail: a TvError's own words and status. */
const safe = (h: Handler): Handler => (db, now, req) => {
  try {
    return h(db, now, req);
  } catch (err) {
    if (err instanceof TvError) return fail(err.status, { error: err.message });
    throw err;
  }
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = (v: unknown) => typeof v === "string" && v.length >= 1 && v.length <= 64;
const bad = (error = "That request wasn't right. Reload the page and try again.") => fail(400, { error });

route("GET", "/api/staff/tv", safe((db, now, req) => {
  if (req.url.searchParams.get("states") === "1") {
    const ids = listScreens(db, now).map((x) => x.id);
    wakeScreens();
    return ok({ states: screenStates(ids), now: Date.now() });
  }
  const { settings, version } = getSettings(db, now);
  return ok({ slides: listSlides(db, now), settings, version, screens: listScreens(db, now), types: onlineTypes(), screenBase: `${here()}/tv` });
}));

/** This demo's own address, for screen links (production: the booking site's address). */
const here = () => (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");

route("POST", "/api/staff/tv", safe((db, now, req) => {
  const b = req.body ?? {};
  const by = actor();
  switch (b.action) {
    case "settings":
      if (!b.settings || typeof b.settings !== "object") return bad();
      return ok({ ok: true, settings: saveSettings(db, now, by, b.settings) });
    case "slide": {
      if (!ID(b.id)) return bad();
      const okDay = (v: unknown) => v === undefined || v === null || (typeof v === "string" && DAY.test(v));
      if (!okDay(b.showFrom) || !okDay(b.showUntil)) return bad("Dates look like 2026-12-24.");
      if (b.seconds !== undefined && b.seconds !== null && !(Number.isInteger(b.seconds) && b.seconds >= 5 && b.seconds <= 60)) return bad("Seconds: 5 to 60.");
      if (b.enabled !== undefined && typeof b.enabled !== "boolean") return bad();
      if (b.label !== undefined && (typeof b.label !== "string" || b.label.trim().length > 60)) return bad("Names: 60 characters at most.");
      updateSlide(db, now, by, b.id, {
        enabled: b.enabled,
        showFrom: b.showFrom,
        showUntil: b.showUntil,
        seconds: b.seconds,
        label: typeof b.label === "string" ? b.label.trim() : undefined,
      });
      return ok({ ok: true });
    }
    case "order":
      if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > 200 || !b.ids.every(ID)) return bad();
      reorder(db, now, by, b.ids);
      return ok({ ok: true });
    case "delete":
      if (!ID(b.id)) return bad();
      deleteSlide(db, now, by, b.id);
      return ok({ ok: true });
    case "screen-add": {
      const name = typeof b.name === "string" ? b.name.trim() : "";
      if (!name || name.length > 40) return bad("Give the screen a name (40 characters at most).");
      const s = createScreen(db, now, by, name);
      // The key is shown once, here, and never again (production keeps only its hash; the demo also keeps it for its button).
      return ok({ ok: true, id: s.id, url: `${here()}/tv?k=${s.key}` });
    }
    case "screen-revoke":
      if (!ID(b.id)) return bad();
      revokeScreen(db, now, by, b.id);
      return ok({ ok: true });
    case "reload":
      reloadScreens(db, now, by);
      return ok({ ok: true });
    case "remote": {
      if (!ID(b.screenId) || !isRemoteCommand(b.command) || (b.slideId !== undefined && !ID(b.slideId))) return bad();
      if (!listScreens(db, now).some((x) => x.id === b.screenId)) return fail(404, { error: "That screen isn't there any more. Reload the page." });
      const cmd = sendCommand(b.screenId, b.command, b.slideId);
      return ok({ ok: true, seq: cmd.seq });
    }
    default:
      return bad();
  }
}));

route("PUT", "/api/staff/tv/upload", safe((db, now, req) => {
  if (!isUpload(req.body)) return fail(400, { error: "Choose a picture to add." });
  return ok({ ok: true, ...addImage(db, now, actor(), req.body) });
}));

/**
 * Who may read the TV's feed: a registered screen (its key in ?k=), or, with ?preview=1, a signed-in owner who can see the
 * reception-tv feature (Preview on Clinic › Reception TV). Anyone else gets a plain 401 (production's lib/tv-route.ts).
 */
function tvReader(db: Db, url: URL): Res | null {
  if (url.searchParams.get("preview") === "1") {
    const role = currentRole();
    const features = currentFeatures();
    return featureVisible("reception-tv", demoMe(role, features), features["reception-tv"]) ? null : fail(404, { error: NOT_FOUND });
  }
  return screenForKey(db, url.searchParams.get("k")) ? null : fail(401, { error: "This screen isn't set up." });
}

route("GET", "/api/tv/feed", safe((db, now, req) => tvReader(db, req.url) ?? ok(buildFeed(db, now))));

route("GET", "/api/tv/remote", (db, _now, req) => {
  const q = req.url.searchParams;
  const id = screenIdForKey(db, q.get("k"));
  if (!id) return fail(401, { error: "This screen isn't set up." });
  reportState(id, q.get("at"), q.get("paused") === "1", q.get("radio"), q.get("vol"));
  const { cmd, awake } = latestCommand(id);
  return ok({ ...(cmd ?? { seq: 0 }), wait: awake ? FAST_MS : IDLE_MS });
});
