import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { featureVisible, type FeatureKey } from "@/core/features";
import { FEATURES_COOKIE, parseFeatures } from "./features";
import { ROLE_COOKIE, demoMe, parseRole } from "./roles";

/**
 * For a new feature's page (a server component layout), as production's featurePage (lib/feature-gate.ts): 404 unless
 * the feature is visible to whoever is signed in. Demo: who that is and the switches both come from the session cookies.
 */
export function featurePage(key: FeatureKey) {
  const jar = cookies();
  const settings = parseFeatures(jar.get(FEATURES_COOKIE)?.value);
  if (!featureVisible(key, demoMe(parseRole(jar.get(ROLE_COOKIE)?.value), settings), settings[key])) notFound();
}
