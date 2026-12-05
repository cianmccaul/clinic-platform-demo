/**
 * Booking links (December 2026, as in production): a link to the booking page that opens it at a particular treatment,
 * appointment type or therapist, so emails and posts can send patients straight to the right place and still book (and
 * pay) through the Hub, not the diary system's own booking page.
 *
 *   ?appointment_type_id=<diary id>&practitioner_id=<diary id>
 *       The diary system's own names, so its booking link works with just the start swapped to the Hub's booking page
 *       (business_id is ignored). Also accepted: ?type= and ?practitioner=.
 *   ?treatment=pediatric-physio                 a tab or dropdown on step 1, by its key (one, or the full path)
 *   ?treatment=physiotherapy/pediatric-physio
 *   &patient=new | return                       answers New / Return under it
 *
 * In the demo, for example: /?treatment=pediatric-physio&patient=new, or /?appointment_type_id=215&practitioner_id=106.
 *
 * Opening at a type goes straight to step 2 (practitioner); with a practitioner too, to step 3 (times) if that
 * practitioner offers the type. Anything that doesn't match (an archived type, a typo) is ignored: the patient just sees
 * the normal menu, never an error. Pure, unit-tested in tests/core/booking-link.test.ts.
 */
import { kindOnPath, nodesAt, pathToType, type MenuBranch, type MenuNode, type MenuType } from "./booking-menu.ts";
import type { PatientKind } from "./patient-kind.ts";

export type BookingLink<T extends MenuType> = {
  /** Dropdowns to open on step 1 (the type's parents when a type is chosen). */
  menu: string[];
  /** Chosen appointment type: go to step 2. */
  type: T | null;
  /** The New / Return answer the path implies. */
  kind: PatientKind | null;
  /** Pick this therapist on step 2 if they offer the type. */
  practitionerId: string | null;
};

const param = (p: URLSearchParams, ...names: string[]) => {
  for (const n of names) {
    const v = p.get(n)?.trim();
    if (v) return v;
  }
  return null;
};

/** "new" / "return" / "returning" (any case) → the menu's answer key. */
export function patientParam(v: string | null): PatientKind | null {
  if (!v) return null;
  const s = v.toLowerCase();
  if (s === "new") return "new";
  if (s === "return" || s === "returning") return "returning";
  return null;
}

/** The path to a node: a full path ("a/b") or a single key found anywhere (shallowest first). */
function findPath<T extends MenuType>(root: MenuBranch<T>, treatment: string): string[] | null {
  const keys = treatment.toLowerCase().split("/").map((k) => k.trim()).filter(Boolean);
  if (!keys.length) return null;
  if (keys.length > 1) return nodesAt(root, keys).length === keys.length ? keys : null;
  let level: { node: MenuNode<T>; path: string[] }[] = root.children.map((c) => ({ node: c, path: [c.key] }));
  while (level.length) {
    const hit = level.find((l) => l.node.key === keys[0] && l.node.kind !== "link");
    if (hit) return hit.path;
    level = level.flatMap((l) => (l.node.kind === "branch" ? l.node.children.map((c) => ({ node: c, path: [...l.path, c.key] })) : []));
  }
  return null;
}

export function resolveBookingLink<T extends MenuType>(params: URLSearchParams, root: MenuBranch<T>): BookingLink<T> | null {
  const typeId = param(params, "appointment_type_id", "type");
  const practitionerId = param(params, "practitioner_id", "practitioner");
  const kind = patientParam(param(params, "patient"));
  const treatment = param(params, "treatment");

  // 1. An exact appointment type (only if it's in the menu, i.e. bookable here).
  if (typeId) {
    const path = pathToType(root, typeId, kind);
    if (path) {
      const leaf = nodesAt(root, path).at(-1);
      if (leaf?.kind === "type") return { menu: path.slice(0, -1), type: leaf.type, kind: kindOnPath(root, path), practitionerId };
    }
  }

  // 2. A tab / dropdown, then the New / Return answer under it.
  if (treatment) {
    let path = findPath(root, treatment);
    if (path) {
      let node = nodesAt(root, path).at(-1);
      if (kind && node?.kind === "branch") {
        const answer = node.children.find((c) => c.kind !== "link" && c.patientKind === kind);
        if (answer) {
          path = [...path, answer.key];
          node = answer;
        }
      }
      // Only one appointment left: choose it.
      while (node?.kind === "branch" && node.children.length === 1 && node.children[0].kind !== "link") {
        path = [...path, node.children[0].key];
        node = node.children[0];
      }
      if (node?.kind === "type") return { menu: path.slice(0, -1), type: node.type, kind: kindOnPath(root, path), practitionerId };
      if (node?.kind === "branch") return { menu: path, type: null, kind: kindOnPath(root, path), practitionerId: null };
    }
  }
  return null;
}

/** The link for a type (and therapist), for staff to copy. */
export function bookingLinkFor(base: string, typeId: string, practitionerId?: string | null) {
  const u = new URL(base);
  u.searchParams.set("appointment_type_id", typeId);
  if (practitionerId) u.searchParams.set("practitioner_id", practitionerId);
  return u.toString();
}
