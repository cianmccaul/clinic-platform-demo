"use client";

import { useEffect, useState } from "react";
import type { KpiPayload } from "@/lib/kpi2";
import { DashLink, HqIcon, useHqCounts, type IconKey } from "@/components/dashboard/hq";
import { FEATURES } from "@/core/features";
import { cdnrPct, goldBadge, iaRebookPct, utilisationPct, GOLD, type Figures, type Gold, type GoldKey, type Period } from "@/core/weekly-numbers";
import { kpiTone } from "@/components/dashboard/tones";

/**
 * The HQ home pages (17 Nov 2026). Owners: Overview, with the KPI report's number cards (/api/admin/kpis) as the
 * KPI page shows them, Needs you, and "Coming next" panels (no made-up figures). Reception: Front desk, with
 * Needs you and quick links, no figures or money totals. Therapists: Home, with quick links to their own pages.
 */

/** One tidy card for what's planned: a title, a short list, and how it will arrive. No figures until they're real. */
export function ComingNext({ title, items, note }: { title: string; items: string[]; note?: string }) {
  return (
    <section className="hq-card hq-next" aria-labelledby="hq-next-title">
      <div className="hq-card-head">
        <div>
          <h2 id="hq-next-title">{title}</h2>
        </div>
        <span className="hq-chip">Coming next</span>
      </div>
      <div className="hq-card-body">
        <ul className="hq-list">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        {note && <p className="hq-card-note">{note}</p>}
      </div>
    </section>
  );
}

type Need = { key: string; label: string; href: string; count: number | null | undefined };

/** Things waiting for someone, counted from what the dashboard already reads. Each links to its page. */
function NeedsYou({ perms }: { perms: string[] }) {
  const [fetched, setCounts] = useState<Record<string, number | null>>({});
  const shell = useHqCounts(); // Call messages and Not invoiced yet: the sidebar's counts, not a second fetch
  const counts: Record<string, number | null | undefined> = { ...fetched, messages: shell.messages, uninvoiced: shell.uninvoiced };
  useEffect(() => {
    const get = (key: string, url: string, count: (d: any) => number) =>
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => setCounts((c) => ({ ...c, [key]: count(d) })))
        .catch(() => setCounts((c) => ({ ...c, [key]: null })));
    if (perms.includes("bookings:view")) {
      get("waitlist", "/api/admin/waitlist", (d) => (d.open ?? []).filter((e: any) => e.status === "active" || e.status === "offered").length);
    }
    if (perms.includes("phone-booking")) get("payLinks", "/api/admin/pay-links", (d) => (d.links ?? []).filter((l: any) => l.status === "pending").length);
  }, [perms]);

  const rows: Need[] = [
    perms.includes("messages:use") && { key: "messages", label: "Call messages open", href: "/dashboard/messages", count: counts.messages },
    perms.includes("bookings:view") && { key: "waitlist", label: "Waiting on the waitlist", href: "/dashboard/waitlist", count: counts.waitlist },
    perms.includes("bookings:view") && { key: "uninvoiced", label: "Not invoiced yet", href: "/dashboard/uninvoiced", count: counts.uninvoiced },
    perms.includes("phone-booking") && { key: "payLinks", label: "Payment links not paid yet", href: "/dashboard/bookings", count: counts.payLinks },
  ].filter(Boolean) as Need[];
  if (!rows.length) return null;

  return (
    <section className="hq-card" aria-labelledby="hq-needs">
      <div className="hq-card-head">
        <div>
          <h2 id="hq-needs">Needs you</h2>
          <p>Open items across the dashboard, as of now.</p>
        </div>
      </div>
      <ul className="hq-needs">
        {rows.map((r) => (
          <li key={r.key}>
            <DashLink href={r.href}>
              <span className={`hq-needs-count${r.count ? " is-on" : ""}`}>{r.count === undefined ? "…" : r.count === null ? "–" : r.count}</span>
              <span className="hq-needs-label">{r.label}</span>
              <HqIcon name="chevron" size={14} />
            </DashLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Card = KpiPayload["cards"][number];
const ICON: Record<string, IconKey> = { "north-star": "chart", revenue: "receipt", "new-patients": "users", active: "activity", rebooking: "calendar", utilisation: "clock", missed: "alert" };
const arrow = (dir: Card["change"]["dir"]) => (dir === "up" ? "↗ " : dir === "down" ? "↘ " : "");

function NumberCard({ c }: { c: Card }) {
  const tone = c.change.good == null ? "" : c.change.good ? " is-good" : " is-bad";
  return (
    <article className="hq-stat">
      <p className="hq-stat-label">
        <span className={`hq-icon-tile ${kpiTone(c.id)}`}>
          <HqIcon name={ICON[c.id] ?? "chart"} size={15} />
        </span>
        {c.label}
      </p>
      <div className="hq-stat-row">
        <p className="hq-stat-value">{c.value}</p>
        <p className={`hq-stat-change${tone}`}>
          <span aria-hidden="true">{arrow(c.change.dir)}</span>
          {c.change.text}
        </p>
      </div>
      <p className="hq-stat-note">{c.meaning}</p>
    </article>
  );
}

type Quick = { href: string; label: string; icon: IconKey; need: string; tone: string };
/** Reception's quick links (Front desk), then a therapist's own pages (Home). Each only with its page's permission. */
const DESK: Quick[] = [
  { href: "/dashboard/book", label: "Book a patient", icon: "phone", tone: "ocean", need: "phone-booking:own" },
  { href: "/dashboard/bookings", label: "Online bookings", icon: "globe", tone: "teal", need: "bookings:view" },
  { href: "/dashboard/appointments", label: "Appointments", icon: "calendar", tone: "indigo", need: "bookings:manage" },
];
const OWN: Quick[] = [
  { href: "/dashboard/book", label: "Book a patient in", icon: "phone", tone: "ocean", need: "phone-booking:own" },
  { href: "/dashboard/take-payment", label: "Payment for a past appointment", icon: "card", tone: "green", need: "phone-booking:own" },
  { href: "/dashboard/timesheets", label: "Timesheets", icon: "clock", tone: "amber", need: "timesheets" },
  { href: "/dashboard/help", label: "Guides", icon: "book", tone: "violet", need: "guides:therapist" },
];

/** Front desk (reception) or Home (therapists): what needs doing, and the pages used most. No KPIs, no money totals. */
export function FrontDesk({ perms, timesheets, desk }: { perms: string[]; timesheets: boolean; desk: boolean }) {
  const links = (desk ? DESK : OWN).filter((q) => (q.need === "timesheets" ? timesheets : perms.includes(q.need)));
  return (
    <div className="hq-section hq-grid hq-grid-wide">
      <NeedsYou perms={perms} />
      <section className="hq-card" aria-labelledby="hq-quick">
        <div className="hq-card-head">
          <div>
            <h2 id="hq-quick">{desk ? "Quick links" : "Your pages"}</h2>
          </div>
        </div>
        <ul className="hq-needs">
          {links.map((q) => (
            <li key={q.href}>
              <DashLink href={q.href}>
                <span className={`hq-icon-tile tone-${q.tone}`}>
                  <HqIcon name={q.icon} size={15} />
                </span>
                <span className="hq-needs-label">{q.label}</span>
                <HqIcon name="chevron" size={14} />
              </DashLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The owner's home in HQ: last week's KPI figures, what needs someone now, and what's coming. */
export function Overview({ perms, features = [] }: { perms: string[]; features?: string[] }) {
  const [d, setD] = useState<KpiPayload | null>(null);
  const [error, setError] = useState("");
  const kpis = perms.includes("kpis:view");
  useEffect(() => {
    if (!kpis) return;
    fetch("/api/admin/kpis", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Couldn't load the figures.");
        setD(j.data);
      })
      .catch((e) => setError(e.message));
  }, [kpis]);

  return (
    <div className="hq-overview">
      {kpis && (
        <section className="hq-section" aria-labelledby="hq-figures">
          <h2 id="hq-figures" className="hq-eyebrow">
            {d ? `Week of ${new Date(`${d.week.from}T12:00:00Z`).toLocaleDateString("en-IE", { day: "numeric", month: "short" })}` : "Last week"}
          </h2>
          {error ? (
            <p className="hq-quiet-card">{error}</p>
          ) : !d ? (
            <p className="hq-quiet-card">Working out the figures. The first time can take a minute or two…</p>
          ) : (
            <div className="hq-grid">
              <NumberCard c={d.northStar} />
              {d.cards.map((c) => (
                <NumberCard key={c.id} c={c} />
              ))}
            </div>
          )}
        </section>
      )}
      <div className="hq-section hq-grid hq-grid-wide">
        {features.includes("weekly-numbers") && <WeeklyCard />}
        {perms.includes("features:preview") && <NewForYou />}
        <NeedsYou perms={perms} />
        <ComingNext title="Coming next on Overview" items={["Today's diary: who's in, free gaps and the machines", "Money this month: takings against the target, and invoices still to send"]} />
      </div>
    </div>
  );
}

/**
 * "New for you" (owners and super admins): the newest feature on What's new this person hasn't dismissed
 * (core/features.ts). Dismissing is remembered per person (app/api/staff/whats-new).
 */
function NewForYou() {
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => {
    fetch("/api/staff/whats-new", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setDismissed(j.dismissed ?? []))
      .catch(() => {});
  }, []);
  const f = dismissed && FEATURES.find((x) => !dismissed.includes(x.key));
  if (!f) return null;
  const dismiss = () => {
    setDismissed([...dismissed, f.key]);
    fetch("/api/staff/whats-new", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dismiss: f.key }) }).catch(() => {});
  };
  return (
    <section className="hq-card" aria-labelledby="hq-new">
      <div className="hq-card-head">
        <div>
          <h2 id="hq-new">New for you: {f.name}</h2>
          <p>{f.what}</p>
        </div>
        <span className="hq-chip">What&apos;s new</span>
      </div>
      <div className="hq-card-body row-actions">
        <DashLink className="hq-btn hq-btn-sm" href="/dashboard/whats-new">
          See What&apos;s new
        </DashLink>
        <button type="button" className="hq-btn hq-btn-sm hq-btn-quiet" onClick={dismiss}>
          Dismiss
        </button>
      </div>
    </section>
  );
}

const GOLD_CLASS: Record<Gold, string> = { meets: "is-good", close: "is-warn", below: "is-bad" };
const GOLD_TEXT: Record<Gold, string> = { meets: "meets the gold standard", close: "close to it", below: "below the gold standard" };

/** "Against the gold standards" (weekly-numbers switch): last week's clinic IA rebook %, CDNR % and utilisation, with their badges. */
function WeeklyCard() {
  const [d, setD] = useState<{ period: Period; clinic: Figures } | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/admin/weekly-numbers?last=1", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Couldn't load the weekly numbers.");
        setD(j.data);
      })
      .catch((e) => setError(e.message));
  }, []);
  const rows: { key: GoldKey; value: number | null }[] = d ? [
    { key: "iaRebook", value: iaRebookPct(d.clinic) },
    { key: "cdnr", value: cdnrPct(d.clinic) },
    { key: "utilisation", value: utilisationPct(d.clinic) },
  ] : [];
  const pct = (v: number | null) => (v == null ? "–" : `${Math.round(v * 100)}%`);
  return (
    <section className="hq-card" aria-labelledby="hq-weekly">
      <div className="hq-card-head">
        <div>
          <h2 id="hq-weekly">Against the gold standards</h2>
          <p>{d ? d.period.label : "Last week"}, the whole clinic.</p>
        </div>
        <span className="hq-chip is-trying">Trying</span>
      </div>
      <div className="hq-card-body">
        {error ? (
          <p className="secondary">{error}</p>
        ) : d === undefined ? (
          <p className="secondary">Working out the numbers. The first time can take a minute or two…</p>
        ) : d === null ? (
          <p className="secondary">No finished week yet.</p>
        ) : (
          <ul className="stack-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {rows.map((r) => {
              const g = goldBadge(r.key, r.value);
              return (
                <li key={r.key}>
                  <strong>{GOLD[r.key].label}</strong> {pct(r.value)}{" "}
                  {g && <span className={`badge ${GOLD_CLASS[g]}`}>{GOLD_TEXT[g]}</span>} <span className="secondary">(gold: {GOLD[r.key].standard})</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="row-actions">
          <DashLink className="hq-btn hq-btn-sm" href="/dashboard/weekly">
            Open Weekly numbers
          </DashLink>
        </div>
      </div>
    </section>
  );
}
