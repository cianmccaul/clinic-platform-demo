/**
 * The demo's "server": answers the same /api/... requests as production,
 * with the same response shapes, from the browser-side store. Each handler
 * is a short port of the real route in app/api.
 *
 * Like production's requireStaff (lib/staff.ts), a staff route names the
 * permission it needs (core/roles.ts) and refuses anyone whose role hasn't
 * got it, whatever the page showed: hiding a link is never the security.
 * Who is asking is the demo's "Viewing as" choice (demo/roles.ts).
 */
import { can, type Permission } from "@/core/roles";
import { featureVisible, type FeatureKey } from "@/core/features";
import { currentRole, demoMe } from "../roles";
import { currentFeatures } from "../features";
import type { Db } from "./db";
import { ROUTE_FEATURES, ROUTE_NEEDS } from "./permissions";

export type Req = { method: string; url: URL; body: any; params: Record<string, string> }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Res = { status?: number; json: unknown };
export type Handler = (db: Db, now: number, req: Req) => Res;

type Route = { method: string; pattern: RegExp; keys: string[]; handler: Handler; need?: Permission; feature?: FeatureKey };
const routes: Route[] = [];

/** Production's words when a role doesn't include something (lib/staff.ts). */
export const NOT_YOUR_ROLE = "Your role doesn't include this. Ask an owner if you need it.";

/** Register a route: path like "/api/rebook/:token". `need`: staff only, with this permission. */
export function route(method: string, path: string, handler: Handler, need?: Permission) {
  const keys: string[] = [];
  const pattern = new RegExp(`^${path.replace(/:([a-zA-Z]+)/g, (_, k) => (keys.push(k), "([^/]+)"))}$`);
  routes.push({ method, pattern, keys, handler, need: need ?? ROUTE_NEEDS[`${method} ${path}`], feature: ROUTE_FEATURES[`${method} ${path}`] });
}

/** The permission a request needs, or undefined for a public (patient) route. For tests and the permissions table. */
export function routeNeed(method: string, pathname: string): Permission | undefined | null {
  const r = routes.find((x) => x.method === method && x.pattern.test(pathname));
  return r ? r.need : null;
}

/** Every staff route and what it needs, e.g. "GET /api/admin/kpis" → "kpis:view". */
export const staffRoutes = () => routes.filter((r) => r.need).map((r) => ({ method: r.method, pattern: r.pattern.source, need: r.need!, feature: r.feature }));

/** Production's words for a feature that isn't visible to you (lib/feature-gate.ts): a plain 404, so nobody can tell it exists. */
export const NOT_FOUND = "Not found.";
export const STOCK_NOT_YOUR_ROLE = "Your role doesn't include this. Ask an owner if you need it.";

export function dispatch(db: Db, now: number, method: string, url: URL, body: unknown): Res | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = url.pathname.match(r.pattern);
    if (!m) continue;
    // A new feature's route (production's requireFeature): 404 to anyone it isn't visible to, a missing permission included.
    if (r.feature) {
      const role = currentRole();
      const me = demoMe(role, currentFeatures());
      if (!featureVisible(r.feature, me, currentFeatures()[r.feature])) return { status: 404, json: { error: NOT_FOUND } };
      if (r.need && !can(role, r.need)) {
        // The stock shop (December 2026, production's lib/stock-route.ts): someone who can see the shop but asks for more
        // than their role allows is told so plainly. Everywhere else a missing permission stays a 404.
        if (r.feature === "stock-shop" && can(role, "stock:flag")) return { status: 403, json: { error: STOCK_NOT_YOUR_ROLE } };
        return { status: 404, json: { error: NOT_FOUND } };
      }
    }
    if (r.need && !can(currentRole(), r.need)) return { status: 403, json: { error: NOT_YOUR_ROLE } };
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    return r.handler(db, now, { method, url, body, params });
  }
  return null;
}

export const ok = (json: unknown): Res => ({ json });
export const fail = (status: number, json: unknown): Res => ({ status, json });
