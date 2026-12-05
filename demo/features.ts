/**
 * Demo only: the new features' switches (core/features.ts), kept per browser session like the role (demo/roles.ts).
 * Production keeps them in Redis, `features:<key>`; here they're a session cookie, so the dashboard's layout (a server
 * component) can draw the right sidebar on the first paint, and closing the browser puts the demo back to its defaults.
 *
 * The demo's defaults: Reception TV, Stock shop and the Weekly numbers on Trying, so an owner sees them straight away and can flip
 * Stock shop to On, then switch to Reception and see it appear. Everything else Off, as in production.
 */
import { FEATURE_KEYS, allSettings, visibleFeatures, type FeatureKey, type FeatureSetting } from "@/core/features";
import type { Permission } from "@/core/roles";

export const FEATURES_COOKIE = "northbank-demo-features";

export const DEMO_FEATURE_DEFAULTS: Partial<Record<FeatureKey, FeatureSetting>> = {
  "reception-tv": { state: "trying" },
  "stock-shop": { state: "trying" },
  "weekly-numbers": { state: "trying" },
  "weekly-numbers-therapists": { state: "trying" },
};

/** The cookie's value (or nothing) → every feature's setting. Missing: the demo's defaults; odd values: off. */
export function parseFeatures(raw: string | undefined | null): Record<FeatureKey, FeatureSetting> {
  if (!raw) return allSettings(DEMO_FEATURE_DEFAULTS);
  try {
    const o = JSON.parse(decodeURIComponent(raw));
    return allSettings(o && typeof o === "object" ? o : {});
  } catch {
    return allSettings(DEMO_FEATURE_DEFAULTS);
  }
}

/** Only what isn't off is kept, so the cookie stays small. */
export const serialiseFeatures = (s: Record<FeatureKey, FeatureSetting>) =>
  encodeURIComponent(JSON.stringify(Object.fromEntries(FEATURE_KEYS.filter((k) => s[k].state !== "off").map((k) => [k, s[k]]))));

// ---- the current settings: the cookie in a browser; tests (Node) set them directly

let forced: Record<FeatureKey, FeatureSetting> | null = null;

function readCookie(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split(/;\s*/)
    .map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)])
    .find(([k]) => k === FEATURES_COOKIE)?.[1];
}

export function currentFeatures(): Record<FeatureKey, FeatureSetting> {
  return forced ?? parseFeatures(readCookie());
}

export function setFeatures(s: Record<FeatureKey, FeatureSetting>) {
  if (typeof document === "undefined") {
    forced = s;
    return;
  }
  forced = null;
  // A session cookie (no expiry date): it lasts until the browser is closed, like the role.
  document.cookie = `${FEATURES_COOKIE}=${serialiseFeatures(s)}; path=/; SameSite=Lax`;
}

/** Tests: back to the demo's defaults. */
export function resetFeatures() {
  forced = null;
}

/** The features this person may see right now. */
export const featuresFor = (permissions: readonly Permission[], s = currentFeatures()) => visibleFeatures({ permissions }, s);
