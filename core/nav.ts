/**
 * The dashboard's sidebar (components/dashboard/hq.tsx), for every role (hq-live, 17 Nov 2026).
 * Each link names the permission its page's StaffGate asks for, from core/roles.ts: the sidebar shows a
 * link only when the signed-in person has it, and tests/nav.test.ts fails if a link and its page disagree.
 * Hiding a link is never the security: every page and route checks again on the server (lib/staff.ts).
 * Pure, unit-tested in tests/nav.test.ts.
 */
import { allowedOnWeakSession, type Permission } from "./roles.ts";
import type { FeatureKey } from "./features.ts";

export type Badge = "clashes" | "messages" | "uninvoiced";
export type NavLink = {
  href: string;
  label: string;
  need: Permission;
  /** Timesheets: only for people whose own timesheets are switched on, or who see everyone's. */
  timesheets?: true;
  /** Hub invoices: only once they're switched on. Owners reach the page from Not invoiced yet until then. (On in the demo.) */
  hubInvoices?: true;
  /** A new feature's page: only for people it's visible to (core/features.ts featureVisible). */
  feature?: FeatureKey;
  /** Kept so the page's top bar still names it, but not in the sidebar (a page with nothing real on it yet). */
  hidden?: true;
  badge?: Badge;
};
/** One sidebar item. Pages that belong together share one item and show as tabs. */
export type NavItem = { label: string; icon: string; badge?: Badge; links: NavLink[] };
export type NavGroup = { group?: string; items: NavItem[]; menu?: true };

const one = (icon: string, link: NavLink): NavItem => ({ label: link.label, icon, badge: link.badge, links: [link] });

// Positions and labels changed 27 Nov 2026 (the menu clean-up); every permission and URL is as before.
export const NAV: NavGroup[] = [
  {
    group: "Today",
    items: [
      one("phone", { href: "/dashboard/book", label: "Book a patient in", need: "phone-booking:own" }),
      {
        label: "Appointments",
        icon: "calendar",
        badge: "clashes",
        links: [
          { href: "/dashboard/appointments", label: "Appointments", need: "bookings:manage" },
          { href: "/dashboard/machine-clashes", label: "Machine clashes", need: "bookings:view", badge: "clashes" },
        ],
      },
      one("globe", { href: "/dashboard/bookings", label: "Online bookings", need: "bookings:view" }),
      one("hourglass", { href: "/dashboard/waitlist", label: "Waitlist", need: "bookings:view" }),
      one("message", { href: "/dashboard/messages", label: "Call messages", need: "messages:use", badge: "messages" }),
      one("file", { href: "/dashboard/uninvoiced", label: "Not invoiced yet", need: "bookings:view", badge: "uninvoiced" }),
    ],
  },
  {
    group: "Payments",
    items: [
      one("card", { href: "/dashboard/take-payment", label: "Payment for a past appointment", need: "phone-booking:own" }),
      one("receipt", { href: "/dashboard/invoices", label: "Invoices", need: "bookings:view", hubInvoices: true }),
      one("gift", { href: "/dashboard/vouchers", label: "Gift vouchers", need: "vouchers:use" }),
      one("receipt", { href: "/dashboard/rent", label: "Rent statements", need: "kpis:view" }),
    ],
  },
  {
    group: "Performance",
    items: [
      {
        label: "Numbers",
        icon: "chart",
        links: [
          { href: "/dashboard/kpis", label: "Clinic KPIs", need: "kpis:view" },
          { href: "/dashboard/therapists", label: "Therapist stats", need: "kpis:view" },
          { href: "/dashboard/weekly", label: "Weekly numbers", need: "kpis:view", feature: "weekly-numbers" },
          { href: "/dashboard/weekly/therapists", label: "Weekly numbers by therapist", need: "kpis:view", feature: "weekly-numbers-therapists" },
        ],
      },
      one("megaphone", { href: "/dashboard/marketing", label: "Marketing", need: "kpis:view" }),
    ],
  },
  {
    group: "Team",
    items: [
      one("check", { href: "/dashboard/tasks", label: "Tasks", need: "tasks:use" }),
      // Off the sidebar until it has real content; the page stays.
      one("users", { href: "/dashboard/people", label: "Team", need: "staff:manage", hidden: true }),
      one("calendar", { href: "/dashboard/shifts", label: "Therapist shifts", need: "shifts:manage" }),
      one("clock", { href: "/dashboard/timesheets", label: "Timesheets", need: "guides:therapist", timesheets: true }),
      one("shield", { href: "/dashboard/team", label: "People & access", need: "staff:manage" }),
    ],
  },
  // The stock shop (core/features.ts stock-shop, 1 Dec 2026). Phones get a bottom tab bar instead of the tabs.
  {
    group: "Clinic",
    items: [
      {
        label: "Stock shop",
        icon: "box",
        links: [
          { href: "/dashboard/stock", label: "Shop", need: "stock:flag", feature: "stock-shop" },
          { href: "/dashboard/stock/due", label: "Due soon", need: "stock:flag", feature: "stock-shop" },
          { href: "/dashboard/stock/count", label: "Count", need: "stock:receive", feature: "stock-shop" },
          { href: "/dashboard/stock/basket", label: "Basket", need: "stock:manage", feature: "stock-shop" },
          { href: "/dashboard/stock/labels", label: "Shelf labels", need: "stock:manage", feature: "stock-shop", hidden: true },
        ],
      },
      // The waiting-room TV (core/tv.ts, 4 Dec 2026).
      one("tv", { href: "/dashboard/tv", label: "Reception TV", need: "features:preview", feature: "reception-tv" }),
    ],
  },
  // In the menu under your name at the bottom of the sidebar, not the list.
  {
    group: "Settings",
    menu: true,
    items: [
      one("key", { href: "/dashboard/account", label: "Your sign-in", need: "guides:therapist" }),
      one("book", { href: "/dashboard/help", label: "Guides", need: "guides:therapist" }),
      one("spark", { href: "/dashboard/whats-new", label: "What's new", need: "features:preview" }),
      one("mail", { href: "/dashboard/emails", label: "Emails", need: "emails:edit" }),
    ],
  },
];

export type Viewer = {
  permissions: readonly Permission[];
  /** their own timesheets are switched on */
  timesheets: boolean;
  /** An emailed code on a device not yet approved (lib/staff-me.ts): only the links such a session may open. */
  limited?: boolean;
  /** Hub invoices are switched on (always, in the demo). */
  hubInvoices?: boolean;
  /** The new features this person may see (core/features.ts featureVisible). */
  features?: readonly string[];
};

/** The home page's name: the owners' Overview, reception's Front desk, or a therapist's Home. */
export function homeLabel(v: Viewer): string {
  return v.permissions.includes("kpis:view") ? "Overview" : v.permissions.includes("bookings:view") ? "Front desk" : "Home";
}

export const linkShown = (v: Viewer) => (l: NavLink) =>
  !l.hidden &&
  v.permissions.includes(l.need) &&
  (!v.limited || allowedOnWeakSession(l.need)) &&
  (!l.timesheets || v.timesheets || (!v.limited && v.permissions.includes("timesheets:all"))) &&
  (!l.hubInvoices || !!v.hubInvoices) &&
  (!l.feature || !!v.features?.includes(l.feature));

/** The sidebar this person sees: only links they may open, items with none left dropped, then empty groups. */
export function navFor(v: Viewer): { home: { href: string; label: string; icon: string }; groups: NavGroup[]; menu: NavItem[] } {
  const shown = linkShown(v);
  const groups = NAV.map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, links: it.links.filter(shown) })).filter((it) => it.links.length) })).filter((g) => g.items.length);
  return { home: { href: "/dashboard", label: homeLabel(v), icon: "home" }, groups: groups.filter((g) => !g.menu), menu: groups.find((g) => g.menu)?.items ?? [] };
}

/** Every link in the sidebar, in order, as "Group › Item" or "Group › Item › Tab" (tests and the e2e check read this). */
export function navLabels(v: Viewer): string[] {
  const { home, groups, menu } = navFor(v);
  const items = (prefix: string, list: NavItem[]) => list.flatMap((it) => (it.links.length > 1 ? it.links.map((l) => `${prefix} › ${it.label} › ${l.label}`) : [`${prefix} › ${it.label}`]));
  return [home.label, ...groups.flatMap((g) => items(g.group!, g.items)), ...items("Menu", menu)];
}

// Production serves /dashboard/x at /x on the dashboard's own address, so compare without the prefix.
export const bare = (p: string) => {
  const r = p.replace(/^\/dashboard(?=[/?#]|$)/, "");
  return r.startsWith("/") ? r : `/${r}`;
};

/**
 * A dashboard link for the address it's shown on. Links are written /dashboard/x; on the dashboard's own address
 * that path is a redirect to /x, so there they're written /x, and moving between pages stays client-side.
 * `short`: this page is on the dashboard's own address. The demo has one address, so it's always false here.
 */
export const dashHref = (href: string, short: boolean) => (short && /^\/dashboard(?=[/?#]|$)/.test(href) ? bare(href) : href);

/** Which sidebar item and tab a page belongs to (the longest matching link). Home matches only itself. */
export function currentPlace(pathname: string): { group?: string; item: NavItem; link: NavLink } | null {
  const here = bare(pathname);
  let best: { group?: string; item: NavItem; link: NavLink; score: number } | null = null;
  for (const g of NAV)
    for (const item of g.items)
      for (const link of item.links) {
        const h = bare(link.href);
        const score = here === h || here.startsWith(`${h}/`) ? h.length : -1;
        if (score >= 0 && (!best || score > best.score)) best = { group: g.group, item, link, score };
      }
  return best;
}

/** Whether a sidebar item (from navFor, which copies NAV's items) is the one this page belongs to. Either address. */
export const isCurrentItem = (pathname: string, item: NavItem) => currentPlace(pathname)?.item.label === item.label;
