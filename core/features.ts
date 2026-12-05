/**
 * Dashboard features owners and super admins can switch on and off per role
 * (decision 20 Oct 2026). Today: the Tasks tab, for Reception / admin,
 * Owners and Super admins (therapists never have it). Switching it off hides
 * the tile and refuses its pages and API; nobody's tasks are deleted.
 * Pure, unit-tested in tests/features.test.ts.
 */
import type { Permission, Role } from "./roles.ts";

export const TASK_ROLES = ["admin", "owner", "superadmin"] as const;
export type TaskRole = (typeof TASK_ROLES)[number];
export type TaskSwitch = Record<TaskRole, boolean>;
export const DEFAULT_TASK_SWITCH: TaskSwitch = { admin: true, owner: true, superadmin: true };

/** A stored value made safe: anything missing or odd counts as on. */
export function normaliseTaskSwitch(v: unknown): TaskSwitch {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { admin: o.admin !== false, owner: o.owner !== false, superadmin: o.superadmin !== false };
}

/** Is this permission switched off for this role right now? */
export function featureOff(permission: Permission, role: Role, tasks: TaskSwitch): boolean {
  if (permission !== "tasks:use") return false;
  return !(TASK_ROLES as readonly string[]).includes(role) || !tasks[role as TaskRole];
}

/**
 * New features and their switches (decision 27 Nov 2026; On added 1 Dec 2026 with the stock shop). Every new feature is
 * seen only by owners and super admins (`features:preview`) while it's being tried, even ones meant for reception,
 * therapists or patients later. No new feature emails patients or staff while it's owner-only.
 *
 * - off:    hidden from everyone; owners and super admins see its card on What's new.
 * - trying: visible to owners and super admins only.
 * - on:     every role with the feature's `opens` permission, each with its own view. Only a feature with `opens` can be
 *           On; a stored "on" for any other feature counts as trying.
 *
 * Nav, pages and APIs all use featureVisible. A feature's page or API answers 404 when it isn't visible to that person.
 * Demo: the switches are kept per browser session, like the role (demo/features.ts).
 */
export const FEATURE_STATES = ["off", "trying", "on"] as const;
export type FeatureState = (typeof FEATURE_STATES)[number];
/** `people`: reserved for opening a feature to named people later; stored, not used yet. `since`: when it was first switched from off. */
export type FeatureSetting = { state: FeatureState; people?: string[]; since?: string };
export type FeatureAudience = "owners" | "reception" | "therapists" | "patients";
export type FeatureInfo = {
  key: string;
  name: string;
  /** Two lines on what it does. */
  what: string;
  /** Who it's meant for in the end. Until then: owners and super admins only. */
  forWho: FeatureAudience[];
  why: string;
  /** The number it's meant to move, before vs since switching on. Shown empty until the feature exists. */
  measure?: string;
  /** Its page, once built. "Open it" shows only with one, while trying or on. */
  href?: string;
  /** A screenshot under /public, once there is one. */
  shot?: string;
  /** Can't be switched on yet, and why. */
  locked?: string;
  /** Can be switched On: then everyone whose role has this permission sees it (the stock shop, 1 Dec 2026). Others stay Off / Trying. */
  opens?: Permission;
};

/** Newest first: add new features at the top. */
export const FEATURES = [
  {
    key: "reception-tv",
    name: "Reception TV",
    what: "The waiting-room TV as a calm slideshow: the clinic's own slides, a welcome with the time and weather, the next free appointments with a QR code to book, the award, and Google reviews. Under Clinic › Reception TV.",
    forWho: ["owners", "patients"],
    why: "Patients waiting see what else Northbank offers and how to book it, from a screen that runs itself.",
    href: "/dashboard/tv",
    shot: "/whats-new/reception-tv.png",
  },
  {
    key: "stock-shop",
    name: "Stock shop",
    what: "Clinic supplies in one place: paste a supplier link to add an item, tap Running low or We're out, log deliveries, and count the cupboard from a phone. Under Clinic › Stock shop.",
    forWho: ["owners", "reception", "therapists"],
    why: "Running out of couch roll or gloves mid-clinic. One tap from a shelf QR code tells the owners before it happens.",
    href: "/dashboard/stock",
    shot: "/whats-new/stock-shop.png",
    opens: "stock:flag",
  },
  {
    key: "weekly-numbers",
    name: "Weekly numbers",
    what: "The handful of numbers that run the clinic on one page, each against its weekly target, week by week. Under Performance › Numbers.",
    forWho: ["owners"],
    why: "The owners used to type these up by hand every Monday. Moves: nothing directly; it's the scoreboard for everything else.",
    href: "/dashboard/weekly",
    shot: "/whats-new/weekly-numbers.png",
  },
  {
    key: "weekly-numbers-therapists",
    name: "Weekly numbers by therapist",
    what: "The same numbers for each therapist, side by side, with badges and 8-week trends. A tab next to Weekly numbers.",
    forWho: ["owners", "therapists"],
    why: "To coach each therapist from their own figures, once the clinic numbers are trusted.",
    href: "/dashboard/weekly/therapists",
    shot: "/whats-new/weekly-numbers-therapists.png",
  },
  {
    key: "call-list",
    name: "Call list",
    what: "Patients to ring today: cancelled and didn't rebook, or a first visit with no second booked. Log each call with one tap.",
    forWho: ["reception"],
    why: "Patients who drift away rarely come back on their own. A call within days usually brings them back.",
    measure: "CDNR % and IA rebook %, the 4 weeks before vs since switching on",
  },
  {
    key: "recovery-plans",
    name: "Recovery plans",
    what: "At the first visit the therapist sets how many visits the recovery needs. The dashboard shows how far along each patient is.",
    forWho: ["therapists", "patients"],
    why: "Patients who know the plan are more likely to finish it.",
    measure: "Visits per patient and IA rebook %, the 4 weeks before vs since switching on",
  },
  {
    key: "storyboard-photo",
    name: "Storyboard photo",
    what: "The therapist photographs the storyboard drawn with the patient (the problem and the plan). The patient gets it with their visit summary.",
    forWho: ["therapists", "patients"],
    why: "A picture of the plan helps a patient remember it and stick with it.",
    measure: "IA rebook %, the 4 weeks before vs since switching on",
  },
  {
    key: "between-visit-messages",
    name: "Between-visit messages",
    what: "A short check-in between visits: how the exercises are going, and a reminder of the next appointment.",
    forWho: ["patients"],
    why: "Patients who hear from us between visits cancel less.",
    measure: "Cancellation % and DNA %, the 4 weeks before vs since switching on",
  },
  {
    key: "win-backs",
    name: "Win-backs",
    what: "A friendly email to patients who haven't been in for a while and have nothing booked.",
    forWho: ["patients"],
    why: "Past patients already trust the clinic; many just need a nudge.",
    measure: "Returning patients per month, the 4 weeks before vs since switching on",
  },
  {
    key: "weekly-emails",
    name: "Weekly emails",
    what: "A Monday email with last week's numbers and what needs attention this week.",
    forWho: ["owners"],
    why: "The week's picture arrives without opening the dashboard.",
  },
  {
    key: "review-requests",
    name: "Review requests",
    what: "After a good outcome, the patient is asked for a Google review.",
    forWho: ["patients"],
    why: "More recent reviews bring in more new patients.",
    measure: "New Google reviews, the 4 weeks before vs since switching on",
  },
] as const satisfies readonly FeatureInfo[];
export type FeatureKey = (typeof FEATURES)[number]["key"];
export const FEATURE_KEYS: FeatureKey[] = FEATURES.map((f) => f.key);
export const isFeatureKey = (v: unknown): v is FeatureKey => typeof v === "string" && (FEATURE_KEYS as string[]).includes(v);
export const featureInfo = (key: FeatureKey): FeatureInfo => FEATURES.find((f) => f.key === key)!;

/** A stored value made safe: anything missing or odd is off. A locked feature is always off. */
export function normaliseFeature(key: FeatureKey, v: unknown): FeatureSetting {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const state: FeatureState = !featureInfo(key).locked && (FEATURE_STATES as readonly unknown[]).includes(o.state) ? (o.state as FeatureState) : "off";
  return {
    state,
    ...(Array.isArray(o.people) ? { people: o.people.filter((p): p is string => typeof p === "string") } : {}),
    ...(typeof o.since === "string" ? { since: o.since } : {}),
  };
}

/**
 * May this person see this feature (its sidebar links, page and API)? Trying: owners and super admins. On (only a feature
 * with `opens`): also everyone whose role has that permission. A stored "on" for any other feature counts as trying.
 */
export function featureVisible(key: FeatureKey, viewer: { permissions: readonly Permission[] }, setting: FeatureSetting): boolean {
  const info = featureInfo(key);
  if (info.locked || setting.state === "off") return false;
  if (viewer.permissions.includes("features:preview")) return true;
  return setting.state === "on" && !!info.opens && viewer.permissions.includes(info.opens);
}

/** Every feature's setting, from whatever was stored (missing or odd: off). */
export const allSettings = (stored: Partial<Record<string, unknown>>): Record<FeatureKey, FeatureSetting> =>
  Object.fromEntries(FEATURE_KEYS.map((k) => [k, normaliseFeature(k, stored[k])])) as Record<FeatureKey, FeatureSetting>;

/** The features this person may see (for /api/staff/me and the sidebar). */
export const visibleFeatures = (viewer: { permissions: readonly Permission[] }, settings: Record<FeatureKey, FeatureSetting>): FeatureKey[] =>
  FEATURE_KEYS.filter((k) => featureVisible(k, viewer, settings[k]));

/** Switching one (What's new): remembers when it was first switched from off. Refuses On for a feature without `opens`. */
export function switchFeature(key: FeatureKey, was: FeatureSetting, state: FeatureState, nowIso: string): FeatureSetting | { error: string } {
  const info = featureInfo(key);
  if (info.locked) return { error: info.locked };
  if (state === "on" && !info.opens) return { error: "Opening this to other roles comes later." };
  return normaliseFeature(key, { ...was, state, since: state !== "off" && was.state === "off" ? nowIso : was.since });
}
