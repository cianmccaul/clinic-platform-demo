"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Permission } from "@/core/roles";
import { bare, currentPlace, dashHref, homeLabel, isCurrentItem, linkShown, navFor, type Badge, type NavItem } from "@/core/nav";
import type { Me } from "@/components/dashboard/staff";
import { dublinDay } from "@/core/policy";
import { duration, nowIrishMinutes } from "@/core/timesheets";

/**
 * "HQ": the dashboard's layout for every signed-in role (17 Nov 2026, from a design prototype; every role). A sidebar, a slim top bar and the hq.css tokens around the existing
 * pages, which keep working as before: DashboardShell draws only the page inside it. The sidebar's links and
 * who sees them are in core/nav.ts.
 *
 * One name per page: the sidebar, the top bar and the page title all use the item's label. Pages that
 * belong together share one sidebar item and show as tabs (Appointments · Machine clashes, and so on);
 * every route still works on its own.
 *
 * Moving between pages is client-side (next/link, DashLink below): the shell, the sidebar, who is signed in and the
 * sidebar's counts stay as they are, and only the page itself changes.
 */

type Tab = { href: string; label: string; badge?: Badge };
type Hq = {
  shell: boolean;
  /** On the dashboard's own address, where pages are /x rather than /dashboard/x (core/nav.ts dashHref). */
  short: boolean;
  /** Who is signed in, from the layout's render: what /api/staff/me would say (in the demo, demo/roles.ts). */
  me?: Extract<Me, { signedIn: true }>;
  group?: string;
  label?: string;
  tabs?: Tab[];
};
const HqContext = createContext<Hq>({ shell: false, short: false });
export const useHq = () => useContext(HqContext);

/** A dashboard link written /dashboard/x, for the address it's shown on (core/nav.ts dashHref). */
export function useDashHref() {
  const { short } = useHq();
  return (href: string) => dashHref(href, short);
}

/** A plain link with the same href, for when a fresh page load is wanted (e.g. "Book another patient" from the booking page). */
export function DashA({ href, ...rest }: ComponentProps<"a"> & { href: string }) {
  return <a href={useDashHref()(href)} {...rest} />;
}

/** A link to another dashboard page: client-side, so the shell stays put, and no redirect on the dashboard's own address. */
export function DashLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={useDashHref()(href)} {...rest} />;
}

/** Small stroke icons in the prototype's style (24px grid, 2px stroke), drawn here rather than adding an icon package. */
const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  calendar: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
  hourglass: "M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9",
  alert: "M12 3 2 20h20zM12 10v4M12 17.5v.5",
  message: "M4 5h16v11H9l-5 4z",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4",
  gift: "M4 10h16v11H4zM3 7h18v3H3zM12 7v14M12 7S10 3 7.5 4 9 7 12 7zM12 7s2-4 4.5-3S15 7 12 7z",
  chart: "M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  megaphone: "M3 10v4h4l8 5V5L7 10zM18 9a4 4 0 0 1 0 6",
  check: "M4 5h16v14H4zM8 12l3 3 5-6",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 7",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  timer: "M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 11v3M10 2h4",
  shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  book: "M4 4h6a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h6z",
  key: "M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 11h10M17 11v4M20 11v3",
  menu: "M4 7h16M4 12h16M4 17h16",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  auto: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18",
  out: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H4",
  chevron: "M6 15l6-6 6 6",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
} as const;
export type IconKey = keyof typeof ICONS;
export function HqIcon({ name, size = 16 }: { name: IconKey; size?: number }) {
  return (
    <svg className="hq-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** undefined while loading, null when it couldn't be read (or, for clashes, no recent scan is cached). */
type Counts = { clashes?: number | null; messages?: number | null; uninvoiced?: number | null };
const CountsContext = createContext<Counts>({});
/** The sidebar's counts, for pages that show the same figure (Needs you), so they aren't fetched twice. */
export const useHqCounts = () => useContext(CountsContext);

const COUNTS_EVERY_MS = 60_000;

/** Not invoiced yet asks Cliniko, so it's read when the dashboard opens and then every 10 minutes, not every minute. */
const UNINVOICED_EVERY = 10;

/**
 * How many machine clashes and open call messages (cheap reads: a cached count and one database count), and how many
 * bookings are not invoiced yet (the Overview's figure, so it isn't fetched twice). Fetched once when the dashboard
 * opens (the shell stays put between pages), then again every minute while the tab is showing, and straight after a
 * change saved on any page (the "hq-counts" event: Done on a message, say).
 */
function useCounts(perms: Permission[]) {
  const [counts, setCounts] = useState<Counts>({});
  useEffect(() => {
    const get = (url: string, key: keyof Counts, count: (d: any) => unknown = (d) => d?.count) => // eslint-disable-line @typescript-eslint/no-explicit-any
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        // A failed refresh keeps the last figure; only the first read shows "couldn't read".
        .then((d) => setCounts((c) => ({ ...c, [key]: typeof count(d) === "number" ? (count(d) as number) : (c[key] ?? null) })))
        .catch(() => setCounts((c) => ({ ...c, [key]: c[key] ?? null })));
    let ticks = 0;
    const all = (e?: Event) => {
      if (perms.includes("bookings:view")) get("/api/admin/machine-clashes?count=1", "clashes");
      if (perms.includes("messages:use")) get("/api/staff/messages?count=1", "messages");
      // A saved change (e.g. a phone booking) can change it too, so it's read again then, as well as every 10 minutes.
      if (perms.includes("bookings:view") && (e || ticks++ % UNINVOICED_EVERY === 0)) get("/api/admin/uninvoiced", "uninvoiced", (d) => d?.bookings?.length);
    };
    all();
    const every = setInterval(() => document.visibilityState === "visible" && all(), COUNTS_EVERY_MS);
    window.addEventListener("hq-counts", all);
    return () => {
      clearInterval(every);
      window.removeEventListener("hq-counts", all);
    };
  }, [perms]);
  return counts;
}

type Theme = "system" | "light" | "dark";
const THEME_KEY = "northbank-hq-theme";
function useTheme() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    try {
      const t = localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") setTheme(t);
    } catch {}
  }, []);
  const choose = (t: Theme) => {
    setTheme(t);
    try {
      if (t === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, t);
    } catch {}
  };
  return [theme, choose] as const;
}

/**
 * `top`: shown above every page, inside the content area (the demo's "Try this" card). `foot`: the sidebar's foot,
 * under the menu (the demo's way back to the portfolio). `bar`: extra links in the top bar (the same, on phones).
 */
type Slots = { top?: ReactNode; foot?: ReactNode; bar?: ReactNode };

export function HqProvider({ shell, short, me, children, ...slots }: { shell: boolean; short: boolean; me?: Hq["me"]; children: ReactNode } & Slots) {
  return (
    <HqContext.Provider value={{ shell, short, me }}>
      {shell && me ? (
        <HqShell me={me} short={short} {...slots}>
          {children}
        </HqShell>
      ) : (
        children
      )}
    </HqContext.Provider>
  );
}

const NAV_SCROLL_KEY = "northbank-hq-nav-scroll";

function HqShell({ me, short, top, foot, bar, children }: { me: NonNullable<Hq["me"]>; short: boolean; children: ReactNode } & Slots) {
  const { name, permissions, timesheets, limited, hubInvoices, features } = me;
  const pathname = usePathname() ?? "/dashboard";
  const viewer = { permissions, timesheets, limited, hubInvoices, features };
  const nav = navFor(viewer);
  const atHome = bare(pathname) === "/";
  const here = atHome ? null : currentPlace(pathname);
  const counts = useCounts(permissions);
  const [theme, setTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const tabs = here?.item.links.filter(linkShown(viewer));
  const label = atHome ? homeLabel(viewer) : (here?.link.label ?? "Dashboard");

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  // Pages change client-side, so the sidebar keeps its place by itself; this keeps it over a reload too.
  useLayoutEffect(() => {
    const el = sidebar.current;
    if (!el) return;
    try {
      el.scrollTop = Number(sessionStorage.getItem(NAV_SCROLL_KEY)) || 0;
    } catch {}
    const save = () => {
      try {
        sessionStorage.setItem(NAV_SCROLL_KEY, String(el.scrollTop));
      } catch {}
    };
    el.addEventListener("scroll", save, { passive: true });
    return () => el.removeEventListener("scroll", save);
  }, []);

  const nextTheme: Theme = theme === "system" ? "dark" : theme === "dark" ? "light" : "system";
  const themeLabel = (t: Theme) => (t === "system" ? "follow this device" : t);
  return (
    <HqContext.Provider value={{ shell: true, short, me, group: here?.group, label, tabs: tabs && tabs.length > 1 ? tabs : undefined }}>
      <div className={`hq${open ? " is-drawer-open" : ""}`} data-theme={theme === "system" ? undefined : theme}>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <aside className="hq-sidebar" id="hq-sidebar" aria-label="Dashboard" ref={sidebar}>
          <div className="hq-brand">
            <DashLink className="hq-logo" href="/dashboard">
              {/* Light lettering in dark mode; hq.css shows the one that matches the theme. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hq-logo-light" src="/northbank-wordmark.svg" alt="Northbank Physio" width={118} height={42} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hq-logo-dark" src="/northbank-wordmark-dark.svg" alt="Northbank Physio" width={118} height={42} loading="lazy" />
            </DashLink>
            <p className="hq-eyebrow">
              <span className="hq-brandmark" aria-hidden="true" />
              Operations HQ
            </p>
          </div>
          <nav className="hq-nav">
            <div className="hq-nav-group">
              <ul>
                <li>
                  <DashLink href={nav.home.href} className="hq-navlink" aria-current={atHome ? "page" : undefined}>
                    <HqIcon name="home" />
                    <span className="hq-navlink-label">{nav.home.label}</span>
                  </DashLink>
                </li>
              </ul>
            </div>
            {nav.groups.map((g) => (
              <div className="hq-nav-group" key={g.group}>
                <p className="hq-nav-heading">{g.group}</p>
                <ul>
                  {g.items.map((it) => (
                    <li key={it.label}>
                      <NavRow item={it} active={isCurrentItem(pathname, it)} count={it.badge ? counts[it.badge] : undefined} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <details className="hq-usermenu">
            <summary>
              <span className="hq-avatar" aria-hidden="true">
                {name.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <span className="hq-me">{name}</span>
              <HqIcon name="chevron" size={14} />
            </summary>
            <ul>
              {nav.menu.map((it) => (
                <li key={it.label}>
                  <NavRow item={it} active={isCurrentItem(pathname, it)} />
                </li>
              ))}
              <li>
                <SignOut />
              </li>
            </ul>
          </details>
          {foot && <div className="hq-foot">{foot}</div>}
        </aside>
        <button className="hq-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />
        <div className="hq-main">
          <header className="hq-topbar">
            <button className="hq-btn hq-btn-quiet hq-btn-sm hq-burger" aria-label="Open menu" aria-expanded={open} aria-controls="hq-sidebar" onClick={() => setOpen((o) => !o)}>
              <HqIcon name="menu" size={18} />
            </button>
            <div className="hq-title">
              <p className="hq-title-main">{label}</p>
              <p className="hq-title-sub">{here?.group ?? "Northbank HQ"}</p>
            </div>
            {bar && <div className="hq-bar-extra">{bar}</div>}
            <div className="hq-actions" id="hq-actions" />
            {timesheets && !limited && <ClockButton />}
            <button
              className="hq-btn hq-btn-quiet hq-btn-sm"
              onClick={() => setTheme(nextTheme)}
              aria-label={`Colours: ${themeLabel(theme)}. Switch to ${themeLabel(nextTheme)}.`}
              title="Light or dark"
            >
              <HqIcon name={theme === "dark" ? "moon" : theme === "light" ? "sun" : "auto"} size={17} />
            </button>
          </header>
          <div className="hq-content">
            {top}
            <CountsContext.Provider value={counts}>{children}</CountsContext.Provider>
          </div>
        </div>
      </div>
    </HqContext.Provider>
  );
}

/** Sent when someone clocks in or out, so the top bar and the Timesheets page both show it. */
export const CLOCK_EVENT = "hq-clock";

/**
 * Clock in / Clock out in the top bar, for anyone whose own timesheets are switched on. Shows the running time while
 * clocked in. The same Timesheets API as the page (app/api/staff/timesheets): reads only today, plus the open shift.
 */
function ClockButton() {
  const [open, setOpen] = useState<{ day: string; startMin: number } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, tick] = useState(0);
  const today = dublinDay(new Date().toISOString());
  const load = useCallback(() => {
    const day = dublinDay(new Date().toISOString());
    fetch(`/api/staff/timesheets?from=${day}&to=${day}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setOpen(d.open ? { day: d.open.day, startMin: d.open.startMin } : null))
      // Can't read it: the button stays hidden rather than guess.
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    window.addEventListener(CLOCK_EVENT, load);
    return () => window.removeEventListener(CLOCK_EVENT, load);
  }, [load]);
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [open]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 8000);
    return () => clearTimeout(t);
  }, [error]);
  if (open === undefined) return null;

  // Clocked in on an earlier day and never out: that's fixed on the Timesheets page.
  if (open && open.day !== today)
    return (
      <DashLink href="/dashboard/timesheets" className="hq-btn hq-btn-sm hq-clock is-on" title={`You didn't clock out on ${open.day}. Add the time you finished on Timesheets.`}>
        <HqIcon name="timer" size={15} />
        <span>Fix clock-out</span>
      </DashLink>
    );
  const press = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff/timesheets/clock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: open ? "out" : "in" }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't do that. Try again, or use the Timesheets page.");
      window.dispatchEvent(new Event(CLOCK_EVENT));
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const ran = open ? duration(Math.max(0, nowIrishMinutes() - open.startMin)) : "";
  return (
    <div className="hq-clock-wrap">
      <button
        type="button"
        className={`hq-btn hq-btn-sm hq-clock${open ? " is-on" : ""}`}
        onClick={press}
        disabled={busy}
        title={open ? `Clocked in for ${ran}` : "Clock in now"}
        aria-label={open ? `Clock out. Clocked in for ${ran}.` : "Clock in"}>
        <HqIcon name="timer" size={15} />
        {open && <span className="hq-clock-time">{ran}</span>}
        <span className="hq-clock-label">{open ? "Clock out" : "Clock in"}</span>
      </button>
      {error && (
        <p className="hq-clock-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** One sidebar link: to the item's first page this person may open. */
function NavRow({ item, active, count }: { item: NavItem; active: boolean; count?: number | null }) {
  return (
    <DashLink href={item.links[0].href} className="hq-navlink" aria-current={active ? "page" : undefined}>
      <HqIcon name={item.icon as IconKey} />
      <span className="hq-navlink-label">{item.label}</span>
      {!!count && <span className={`hq-count${item.badge === "clashes" ? " is-warn" : ""}`}>{count}</span>}
    </DashLink>
  );
}

/** The tabs of a sidebar item that holds more than one page (Appointments · Machine clashes, and so on). */
export function HqTabs() {
  const { tabs, label } = useHq();
  const pathname = usePathname() ?? "";
  const counts = useContext(CountsContext);
  if (!tabs) return null;
  return (
    <nav className="hq-tabs" aria-label={`${label} pages`}>
      {tabs.map((t) => {
        const on = bare(pathname) === bare(t.href);
        const n = t.badge ? counts[t.badge] : undefined;
        return (
          <DashLink key={t.href} href={t.href} className="hq-tab" aria-current={on ? "page" : undefined}>
            {t.label}
            {!!n && <span className={`hq-count${t.badge === "clashes" ? " is-warn" : ""}`}>{n}</span>}
          </DashLink>
        );
      })}
    </nav>
  );
}

/**
 * Demo: nobody really signs in, so Sign out says how to be someone else instead. (Production: a plain form post to
 * /api/staff/sign-out that ends the session on the server.)
 */
function SignOut() {
  const [said, setSaid] = useState(false);
  return (
    <>
      <button className="hq-navlink" type="button" aria-expanded={said} onClick={() => setSaid((x) => !x)}>
        <HqIcon name="out" />
        <span className="hq-navlink-label">Sign out</span>
      </button>
      {said && (
        <p className="hq-menu-note" role="status">
          This is a demo, so you stay signed in. To see the dashboard as someone else, use <strong>Viewing as</strong> in the dark demo bar.
        </p>
      )}
    </>
  );
}

/** A page's own buttons in the top bar (DashboardShell's `actions`). */
export function HqActions({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setTarget(document.getElementById("hq-actions")), []);
  return target ? createPortal(children, target) : null;
}
