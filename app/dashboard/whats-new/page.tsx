"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/Brand";
import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import { DashLink } from "@/components/dashboard/hq";
import { FEATURES, type FeatureAudience, type FeatureInfo, type FeatureKey, type FeatureSetting } from "@/core/features";
import { navLabels } from "@/core/nav";
import { PERMISSIONS, can, type Role } from "@/core/roles";

/**
 * What's new (core/features.ts, 27 Nov 2026): every planned feature, newest first, with its switch. Owners and super
 * admins only. Off: only this card. Trying: owners and super admins see it. On (a feature that can open, like the stock
 * shop): every role it's for, each with its own view.
 */
export default function WhatsNewPage() {
  return <StaffGate permission="features:preview" title="What's new">{(me) => <WhatsNew hubInvoices={me.hubInvoices} />}</StaffGate>;
}

const AUDIENCE: Record<FeatureAudience, string> = { owners: "Owners", reception: "Reception", therapists: "Therapists", patients: "Patients" };
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short", year: "numeric" });

function WhatsNew({ hubInvoices }: { hubInvoices: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState<Record<FeatureKey, FeatureSetting> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/staff/whats-new", { cache: "no-store" })
      .then(async (r) => ((await r.json().catch(() => ({}))) as { settings?: Record<FeatureKey, FeatureSetting>; error?: string }))
      .then((j) => (j.settings ? setSettings(j.settings) : setError(j.error ?? "Couldn't load the features.")))
      .catch(() => setError("Couldn't load the features. Try again in a minute."));
  }, []);

  const choose = async (f: FeatureInfo, state: "off" | "trying" | "on") => {
    setSaving(f.key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/staff/whats-new", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: f.key, state }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't change that.");
      setSettings(j.settings);
      setNotice(
        state === "trying"
          ? `${f.name}: trying. Only owners and super admins see it.`
          : state === "on"
            ? `${f.name}: on for everyone it's meant for. Switch "Viewing as" to Reception or Therapist to see their view.`
            : `${f.name}: off.`
      );
      // The sidebar comes from the layout's server render: redraw it with this feature in or out.
      router.refresh();
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <DashboardShell
      bare
      title="What's new"
      lede="New features arrive here first. Only owners and super admins see a feature while it's being tried; nothing emails patients or staff until it opens to them.">
      <div className="stack-4">
        {error && (
          <Notice tone="error">
            <p>{error}</p>
          </Notice>
        )}
        {notice && (
          <p className="hq-quiet-card" role="status">
            {notice}
          </p>
        )}
        {!settings && !error && <p className="secondary">Loading…</p>}
        {settings && (
          <div className="hq-grid hq-grid-wide">
            {FEATURES.map((f) => (
              <FeatureCard key={f.key} f={f} setting={settings[f.key]} saving={saving === f.key} onChoose={(s) => choose(f, s)} />
            ))}
          </div>
        )}
        <section className="hq-quiet-card" aria-labelledby="other-switches">
          <h2 id="other-switches" className="panel-title">
            Other switches
          </h2>
          <p>
            Who has the Tasks tab: <DashLink href="/dashboard/team">People &amp; access</DashLink>, under Features.
          </p>
          <p>
            Hub invoices: {hubInvoices ? "on" : "off, so Invoices is out of the sidebar"}. <DashLink href="/dashboard/invoices">Invoices</DashLink>
          </p>
        </section>
      </div>
    </DashboardShell>
  );
}

function FeatureCard({ f, setting, saving, onChoose }: { f: FeatureInfo; setting: FeatureSetting; saving: boolean; onChoose: (s: "off" | "trying" | "on") => void }) {
  const trying = setting.state !== "off";
  // A stored "on" for a feature that can't open yet counts as trying (core/features.ts).
  const on = setting.state === "on" && !!f.opens;
  const pill = f.locked ? { text: "Not yet", cls: " is-locked" } : on ? { text: "On", cls: " is-trying" } : trying ? { text: "Trying", cls: " is-trying" } : { text: "Off", cls: "" };
  const name = `switch-${f.key}`;
  return (
    <article className="hq-card hq-feature" aria-labelledby={`f-${f.key}`}>
      <div className="hq-card-head">
        <div>
          <h2 id={`f-${f.key}`}>{f.name}</h2>
          <p>{f.what}</p>
        </div>
        <span className={`hq-chip${pill.cls}`}>{pill.text}</span>
      </div>
      <div className="hq-card-body">
        <div className="hq-feature-shot">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.shot ? <img src={f.shot} alt={`${f.name}: a screenshot from this demo`} loading="lazy" width={1280} height={560} /> : <span>Screenshot coming soon</span>}
        </div>
        <dl>
          <dt>For</dt>
          <dd>{f.forWho.map((a) => AUDIENCE[a]).join(", ")} in the end. Owners and super admins until then.</dd>
          <dt>Why</dt>
          <dd>{f.why}</dd>
          {f.measure && (
            <>
              <dt>Measured by</dt>
              <dd>
                {f.measure}.{" "}
                <span className="secondary">
                  {/* The before/since figures arrive with the feature itself. */}
                  {trying && setting.since ? `Trying since ${fmtDay(setting.since)}. ` : ""}Before: – · Since: –
                </span>
              </dd>
            </>
          )}
        </dl>
        <fieldset className="hq-switch" disabled={saving || !!f.locked}>
          <legend>Switch</legend>
          <label>
            <input type="radio" name={name} checked={!trying} onChange={() => onChoose("off")} />
            Off
          </label>
          <label>
            <input type="radio" name={name} checked={trying && !on} onChange={() => onChoose("trying")} />
            Trying
          </label>
          {f.opens ? (
            <label>
              <input type="radio" name={name} checked={on} onChange={() => onChoose("on")} />
              On
            </label>
          ) : (
            <label className="is-off" title="Opening to other roles comes later">
              <input type="radio" name={name} disabled />
              On
            </label>
          )}
          <span className="secondary">{f.locked ?? (f.opens ? "On: everyone it's for sees it, each with their own role's view." : "Opening to other roles comes later.")}</span>
        </fieldset>
        {trying && f.href && !f.locked && (
          <p>
            <DashLink className="hq-btn hq-btn-sm" href={f.href}>
              Open it
            </DashLink>
          </p>
        )}
        <RolePreview f={f} />
      </div>
    </article>
  );
}

const PREVIEW_ROLES: Array<{ role: Role; label: string }> = [
  { role: "admin", label: "Reception" },
  { role: "therapist", label: "Therapist" },
];

/** The sidebar reception and a therapist would get if this feature were opened to them (core/nav.ts navFor). Read-only. */
function RolePreview({ f }: { f: FeatureInfo }) {
  // What they'd see with it On (a feature without `opens` never reaches them, so their sidebar doesn't change).
  const sidebar = (role: Role, features: string[]) =>
    navLabels({ permissions: PERMISSIONS.filter((p) => can(role, p)), timesheets: true, hubInvoices: true, features: f.opens && can(role, f.opens) ? features : [] }).slice(1);
  return (
    <details>
      <summary>Preview as reception / therapist</summary>
      <div className="hq-preview-roles">
        {PREVIEW_ROLES.map(({ role, label }) => {
          const before = sidebar(role, []);
          const after = sidebar(role, [f.key]);
          const added = after.filter((l) => !before.includes(l));
          return (
            <div key={role}>
              <strong>{label}</strong>
              <p className="secondary">
                {added.length ? `${added.length} new in their sidebar.` : f.href ? "No change to their sidebar: this one stays with owners." : "No change to their sidebar: this feature has no page of its own yet."}
              </p>
              <ul>
                {after.map((l) => (
                  <li key={l} className={added.includes(l) ? "is-new" : undefined}>
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
}
