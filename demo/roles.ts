/**
 * Demo only: who you're signed in as. The demo bar's "Viewing as" switch picks one of three made-up people, and
 * everything follows from their role's permissions (core/roles.ts): the sidebar (core/nav.ts navFor), the home page,
 * which pages open, and what the pretend server (demo/server) allows.
 *
 * The choice is kept in a session cookie, so it lasts until the browser is closed, and so the dashboard's layout
 * (a server component) can draw the right sidebar on the very first paint, as production does from the session.
 * Pure apart from reading and writing that cookie; no imports from demo/server.
 */
import { PERMISSIONS, ROLE_LABEL, can, guideAudiences, type Permission, type Role } from "@/core/roles";
import type { FeatureKey, FeatureSetting } from "@/core/features";
import { currentFeatures, featuresFor } from "./features";

export const DEMO_ROLES = ["owner", "admin", "therapist"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
export const ROLE_COOKIE = "northbank-demo-role";
/** The first view is the richest. */
export const DEFAULT_ROLE: DemoRole = "owner";

export type Persona = {
  id: string;
  name: string;
  email: string;
  /** The switch's own word for the role. */
  switchLabel: string;
  /** Their own diary, for a therapist (Cliniko practitioner id). */
  ownPractitionerId: string | null;
  /** Their own timesheets switched on (core/timesheets.ts). */
  timesheets: boolean;
};

export const PERSONAS: Record<DemoRole, Persona> = {
  owner: { id: "staff_ruth", name: "Ruth Doyle", email: "ruth@northbank.example", switchLabel: "Owner", ownPractitionerId: null, timesheets: true },
  admin: { id: "staff_joan", name: "Joan Walsh", email: "joan@northbank.example", switchLabel: "Reception", ownPractitionerId: null, timesheets: true },
  therapist: { id: "staff_sarah", name: "Sarah Byrne", email: "sarah@northbank.example", switchLabel: "Therapist", ownPractitionerId: "101", timesheets: true },
};

export const isDemoRole = (v: unknown): v is DemoRole => typeof v === "string" && (DEMO_ROLES as readonly string[]).includes(v);
export const parseRole = (v: unknown): DemoRole => (isDemoRole(v) ? v : DEFAULT_ROLE);

/** "Ruth Doyle (Owner)": how the audit log and notes name staff, as production does. */
export const staffLabel = (role: DemoRole) => `${PERSONAS[role].name} (${ROLE_LABEL[role]})`;

/**
 * What /api/staff/me says for this person: a strong session on an approved computer, like a real day at the clinic.
 * `features`: the switches (demo/features.ts); the layout passes the cookie's, the pretend server reads its own.
 */
export function demoMe(role: DemoRole, features: Record<FeatureKey, FeatureSetting> = currentFeatures()) {
  const p = PERSONAS[role];
  const permissions = PERMISSIONS.filter((x) => can(role, x)) as Permission[];
  return {
    signedIn: true as const,
    id: p.id,
    name: p.name,
    email: p.email,
    role: role as Role,
    roleLabel: ROLE_LABEL[role],
    strong: true,
    passkeySession: true,
    computer: "approved" as const,
    passkeys: 1,
    waitingDevices: [] as { id: string; name: string; createdAt: string }[],
    timesheets: p.timesheets,
    approvesDevices: role === "owner",
    limited: false,
    approvers: [] as string[],
    permissions,
    // New features this person may see (core/features.ts featureVisible).
    features: featuresFor(permissions, features) as string[],
    // The demo's Hub invoices are on, so Invoices is in the sidebar.
    hubInvoices: true,
    ownPractitionerId: p.ownPractitionerId,
    guides: guideAudiences(role),
  };
}

// ---- the current role: the cookie in a browser; tests (Node) set it directly

let forced: DemoRole | null = null;

function readCookie(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split(/;\s*/)
    .map((c) => c.split("="))
    .find(([k]) => k === ROLE_COOKIE)?.[1];
}

/** Who the demo is signed in as right now. */
export function currentRole(): DemoRole {
  return forced ?? parseRole(readCookie());
}

/** Switch who you are, for the rest of this browser session (a session cookie: no expiry date). */
export function setDemoRole(role: DemoRole) {
  if (typeof document === "undefined") {
    forced = role;
    return;
  }
  forced = null;
  document.cookie = `${ROLE_COOKIE}=${role}; path=/; SameSite=Lax`;
}

/** Tests: back to the default. */
export function resetDemoRole() {
  forced = null;
}
