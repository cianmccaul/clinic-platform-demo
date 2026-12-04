"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Notice } from "@/components/Brand";
import { DashboardShell } from "@/components/dashboard/staff";
import { Spark } from "@/components/dashboard/Spark";
import {
  CLINIC_COLUMNS, CLINIC_KEYS, DEFINITIONS, dataNote, GOLD, THERAPIST_COLUMNS, cdnrPct, clinicCopyCells, dropOffPct, goldBadge, iaRebook7Pct, iaRebookPct, iaRebookSameDayPct,
  packagePct, targetBand, targetsLookOff, therapistCopyCells, tsv, utilisationPct,
  type Band, type ClinicKey, type Figures, type Gold, type GoldKey, type WeeklySettings, type PeriodKind,
} from "@/core/weekly-numbers";
import type { Cached, WeeklyPayload, WeekNotes } from "@/demo/server/weekly";

/**
 * Weekly numbers (core/weekly-numbers.ts): the clinic's top 10 numbers, week by week, and the same per therapist,
 * worked out from Cliniko, against the gold standards, laid out to copy straight into the owners' spreadsheet. Owners
 * and super admins, behind the weekly-numbers and weekly-numbers-therapists switches (the pages' layouts and the APIs
 * answer 404 when off). The two pages are tabs of Performance › Numbers.
 */
const VIEWS: { kind: PeriodKind; label: string }[] = [
  { kind: "week", label: "Weeks" },
  { kind: "month", label: "Months" },
  { kind: "quarter", label: "Quarters" },
];
const pct = (r: number | null) => (r == null ? "–" : `${Math.round(r * 100)}%`);
const hours = (min: number) => `${Math.round(min / 6) / 10}`;
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-IE", { timeZone: "Europe/Dublin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const BAND_CLASS: Record<Band, string> = { met: "is-good", between: "is-warn", below: "is-bad" };
const BAND_TEXT: Record<Band, string> = { met: "target met", between: "between baseline and target", below: "below baseline" };
const GOLD_CLASS: Record<Gold, string> = { meets: "is-good", close: "is-warn", below: "is-bad" };
const GOLD_TEXT: Record<Gold, string> = { meets: "meets the gold standard", close: "close to the gold standard", below: "below the gold standard" };
/** Which number points where: shown next to a red one. */
const SHORT_HINT: Partial<Record<GoldKey, string>> = { iaRebook: "IA problem", package: "IA problem", cdnr: "Follow-up problem", pva: "Follow-up problem" };

async function call(url: string, body?: unknown) {
  const res = await fetch(url, { method: body ? "POST" : "GET", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Something went wrong. Try again.");
  return json;
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function WeeklyNumbers({ tab }: { tab: "clinic" | "therapists" }) {
  const [view, setView] = useState<PeriodKind>("week");
  const [d, setD] = useState<WeeklyPayload | null>(null);
  const [weeks, setWeeks] = useState<WeeklyPayload | null>(null); // therapists' 8-week trends
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const wanted = useRef("");

  const base = tab === "clinic" ? "/api/admin/weekly-numbers" : "/api/admin/weekly-numbers/therapists";
  const load = useCallback(
    async (recalculate = false) => {
      const want = `${tab}:${view}`;
      wanted.current = want;
      setBusy(true);
      setError("");
      try {
        const j = recalculate ? await call("/api/admin/weekly-numbers", { action: "recalculate", view }) : await call(`${base}?view=${view}`);
        // Recalculate answers with the clinic figures; the therapists' page reads its own afterwards.
        const data: WeeklyPayload = recalculate && tab === "therapists" ? (await call(`${base}?view=${view}`)).data : j.data;
        const trend: WeeklyPayload | null = tab === "therapists" ? (view === "week" ? data : (await call(`${base}?view=week`)).data) : null;
        if (wanted.current !== want) return;
        setD(data);
        setWeeks(trend);
        if (recalculate) setNotice("Worked out again from Cliniko, finished weeks too.");
      } catch (e: any) {
        if (wanted.current === want) setError(e.message);
      } finally {
        if (wanted.current === want) setBusy(false);
      }
    },
    [tab, view, base]
  );
  useEffect(() => {
    setD(null);
    setPick(null);
    load();
  }, [load]);

  // Demo: the therapists' tab opens on the last finished period, so its badges and trends have a full week behind them
  // (production opens on the running one).
  const selected = d?.periods.find((p) => p.period.key === pick) ?? (tab === "therapists" ? d?.periods.find((p) => p.complete) : undefined) ?? d?.periods[0] ?? null;
  const partial = d?.periods.some((p) => p.partialData);

  return (
    <DashboardShell
      title={tab === "clinic" ? "Weekly numbers" : "Weekly numbers by therapist"}
      lede={
        tab === "clinic"
          ? "The clinic's top 10 numbers week by week, worked out from Cliniko, against the owners' weekly targets and the gold standards. Copy a week straight into the owners' spreadsheet."
          : "The same numbers for each therapist, worked out from Cliniko, against the gold standards. Copy a therapist's row straight into their sheet."
      }
    >
      <div className="stack-5">
        <div className="tstats-bar">
          <div className="kpi-periods" role="group" aria-label="Period">
            {VIEWS.map((v) => (
              <button key={v.kind} className={`btn ${view === v.kind ? "btn-primary" : "btn-secondary"}`} aria-pressed={view === v.kind} onClick={() => setView(v.kind)}>
                {v.label}
              </button>
            ))}
          </div>
          {d && (
            <p className="kpi-updated">
              Worked out {fmtWhen(d.periods[0]?.computedAt ?? new Date().toISOString())} ·{" "}
              <button className="kpi-link" disabled={busy} onClick={() => load(true)}>
                {busy ? "Working out…" : "Recalculate"}
              </button>
            </p>
          )}
        </div>

        {error && (
          <Notice tone="info" quiet>
            <p>{error}</p>
          </Notice>
        )}
        {notice && (
          <Notice tone="success">
            <p>{notice}</p>
          </Notice>
        )}
        {!d && !error && <p className="secondary">Reading Cliniko and working the numbers out. The first time can take a minute or two…</p>}

        {d && (
          <Notice title="Worth knowing">
            <p>{dataNote(d.dataStart)} The demo&apos;s diary is made up: 16 weeks of believable history.</p>
            {partial && <p>The old diary was still in use for the first weeks, so they may be missing appointments (marked “partly in the old diary”).</p>}
          </Notice>
        )}

        {d && tab === "clinic" && <Clinic d={d} selected={selected} onPick={setPick} onNotice={setNotice} onError={setError} onSaved={() => load()} />}
        {d && tab === "therapists" && <Therapists d={d} weeks={weeks} selected={selected} onPick={setPick} onNotice={setNotice} />}
        {d && <Settings d={d} onSaved={(m) => { setNotice(m); load(); }} onError={setError} />}
        <Definitions />
      </div>
    </DashboardShell>
  );
}

// ---------- clinic ----------

const clinicValue = (f: Figures, key: ClinicKey, notes?: WeekNotes) => (key === "reviews" ? notes?.reviews ?? null : f[key]);

function Clinic({ d, selected, onPick, onNotice, onError, onSaved }: { d: WeeklyPayload; selected: Cached | null; onPick: (k: string) => void; onNotice: (m: string) => void; onError: (m: string) => void; onSaved: () => void }) {
  const weekly = d.kind === "week";
  const off = CLINIC_COLUMNS.filter((c) => targetsLookOff(d.settings.targets[c.key], c.lowerBetter));
  return (
    <>
      {off.length > 0 && (
        <Notice title="A target to check">
          <p>
            {off.map((c) => `${c.label}: target ${d.settings.targets[c.key].target}, baseline ${d.settings.targets[c.key].baseline}`).join("; ")}. Lower is better here, so the target would
            normally be below the baseline. Shown as typed on the owners&apos; sheet; please check it (Settings, below).
          </p>
        </Notice>
      )}
      <section className="panel" aria-labelledby="gt-clinic">
        <h2 id="gt-clinic">Clinic numbers</h2>
        <div className="table-wrap kpi-table-wrap">
          <table className="guide-table kpi-table">
            <thead>
              <tr>
                <th scope="col">{weekly ? "Week" : d.kind === "month" ? "Month" : "Quarter"}</th>
                {CLINIC_COLUMNS.map((c) => (
                  <th scope="col" key={c.key} title={c.section}>
                    {c.label}
                  </th>
                ))}
              </tr>
              {weekly && (
                <tr>
                  <th scope="row" className="secondary">Target / baseline</th>
                  {CLINIC_COLUMNS.map((c) => (
                    <td key={c.key} className="secondary">
                      {d.settings.targets[c.key].target} / {d.settings.targets[c.key].baseline}
                    </td>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {d.periods.map((p) => (
                <tr key={p.period.key}>
                  <th scope="row">
                    <button className="kpi-link" onClick={() => onPick(p.period.key)}>
                      {p.period.label}
                    </button>
                    {!p.complete && <span className="secondary"> (so far)</span>}
                    {p.partialData && <span className="secondary"> (partly in the old diary)</span>}
                  </th>
                  {CLINIC_COLUMNS.map((c) => {
                    const v = clinicValue(p.clinic, c.key, d.notes[p.period.key]);
                    // The targets are weekly: months and quarters aren't coloured.
                    const band = weekly ? targetBand(v, d.settings.targets[c.key], c.lowerBetter) : null;
                    return (
                      <td key={c.key} className="tnum">
                        {band ? (
                          <span className={`badge ${BAND_CLASS[band]}`} title={BAND_TEXT[band]}>
                            {v}
                            <span className="visually-hidden">, {BAND_TEXT[band]}</span>
                          </span>
                        ) : (
                          v ?? "–"
                        )}
                        {c.key === "iasRebooked" && <span className="secondary"> ({pct(iaRebookPct(p.clinic))})</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="kpi-conf">
          {weekly ? "Green: target met. Amber: between the baseline and the target. Red: below the baseline (for CDNR and DNA, lower is better). " : "The targets are weekly, so months and quarters aren't coloured. "}
          Press a {d.kind} for its gold standards{weekly ? ", reviews and notes" : ""}.
        </p>
      </section>
      {selected && <ClinicPeriod key={selected.period.key} d={d} p={selected} onNotice={onNotice} onError={onError} onSaved={onSaved} />}
    </>
  );
}

function ClinicPeriod({ d, p, onNotice, onError, onSaved }: { d: WeeklyPayload; p: Cached; onNotice: (m: string) => void; onError: (m: string) => void; onSaved: () => void }) {
  const notes = d.notes[p.period.key];
  const weekly = d.kind === "week";
  const [reviews, setReviews] = useState(notes?.reviews == null ? "" : String(notes.reviews));
  const [bottleneck, setBottleneck] = useState(notes?.bottleneck ?? "");
  const [actions, setActions] = useState(notes?.actions ?? "");
  const [busy, setBusy] = useState(false);
  const f = p.clinic;
  const save = async () => {
    setBusy(true);
    try {
      const n = reviews.trim() === "" ? null : Number(reviews);
      if (n != null && (!Number.isInteger(n) || n < 0)) throw new Error("Reviews: a whole number, or leave it empty.");
      await call("/api/admin/weekly-numbers", { action: "notes", week: p.period.key, reviews: n, bottleneck, actions });
      onNotice(`Saved for the ${p.period.label.toLowerCase()}.`);
      onSaved();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const copyRow = async () => {
    const ok = await copy(tsv(clinicCopyCells(f, notes?.reviews ?? null)));
    onNotice(ok ? `Copied the ${p.period.label.toLowerCase()} row (${CLINIC_COLUMNS.length} numbers, tab-separated). Paste it into the owners' spreadsheet.` : "Your browser didn't allow copying. Select the numbers in the table instead.");
  };
  return (
    <section className="panel" aria-labelledby="gt-period">
      <h2 id="gt-period">
        {p.period.label}
        {p.complete ? "" : ", so far"}
      </h2>
      <GoldTiles f={f} />
      <p className="kpi-conf">
        Drop-off: {pct(dropOffPct(f))} ({f.droppedOff} of {f.patientsSeen} patients). Appointments that went ahead or were missed: {f.appts}
        {f.cdnrPending ? `; ${f.cdnrPending} cancellation${f.cdnrPending === 1 ? "" : "s"} too recent to judge` : ""}.
      </p>
      {weekly && (
        <div className="stack-3">
          <div className="field">
            <label htmlFor="gt-reviews">Positive Google reviews this week</label>
            <input id="gt-reviews" inputMode="numeric" value={reviews} onChange={(e) => setReviews(e.target.value)} style={{ maxWidth: "8rem" }} />
          </div>
          <div className="field">
            <label htmlFor="gt-bottleneck">Main bottleneck</label>
            <textarea id="gt-bottleneck" rows={2} maxLength={2000} value={bottleneck} onChange={(e) => setBottleneck(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="gt-actions">Actions</label>
            <textarea id="gt-actions" rows={3} maxLength={4000} value={actions} onChange={(e) => setActions(e.target.value)} />
          </div>
          {notes?.updatedBy && <p className="kpi-conf">Last saved by {notes.updatedBy}{notes.updatedAt ? `, ${fmtWhen(notes.updatedAt)}` : ""}.</p>}
        </div>
      )}
      <div className="row-actions">
        {weekly && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={copyRow}>
          Copy numbers
        </button>
      </div>
    </section>
  );
}

/** Shown under the headline IA rebook % (48 hours, the Hub's one rebook rule). */
const rebookUnder = (f: Figures) => `Same day (before leaving) ${pct(iaRebookSameDayPct(f))} · within 7 days ${pct(iaRebook7Pct(f))}`;

/** The bold numbers against the gold standards, each with its badge (and where a red one points). */
function GoldTiles({ f }: { f: Figures }) {
  const tiles: { key: GoldKey; value: number | null; text: string; sub: string; more?: string }[] = [
    { key: "iaRebook", value: iaRebookPct(f), text: pct(iaRebookPct(f)), sub: `${f.iasRebooked} of ${f.ias} IAs, within 48 hours`, more: rebookUnder(f) },
    { key: "package", value: packagePct(f), text: f.packages == null ? "–" : pct(packagePct(f)), sub: f.packages == null ? "Not used yet" : `${f.packages} of ${f.iasRebooked} rebooked IAs` },
    { key: "cdnr", value: cdnrPct(f), text: pct(cdnrPct(f)), sub: `${f.cdnr} CDNR + ${f.dna} DNA of ${f.appts}` },
    { key: "utilisation", value: utilisationPct(f), text: pct(utilisationPct(f)), sub: `${hours(f.treatingMin)} of ${hours(f.availableMin)} hours` },
  ];
  if (f.pva) tiles.push({ key: "pva", value: f.pva.value, text: f.pva.value == null ? "–" : f.pva.value.toFixed(1), sub: f.pva.n ? `from ${f.pva.n} IA${f.pva.n === 1 ? "" : "s"}` : "No IAs old enough yet" });
  return (
    <div className="kpi-tiles">
      {tiles.map((t) => {
        const g = goldBadge(t.key, t.value);
        return (
          <div className="kpi-tile" key={t.key}>
            <p className="kpi-tile-label">
              {GOLD[t.key].label} (gold: {GOLD[t.key].standard})
            </p>
            <p className="kpi-tile-value">{t.text}</p>
            <p className="kpi-tile-sub">{t.sub}</p>
            {t.more && <p className="kpi-tile-sub">{t.more}</p>}
            {g && <span className={`badge ${GOLD_CLASS[g]}`}>{GOLD_TEXT[g]}</span>}
            {g === "below" && GOLD[t.key].hint && <p className="kpi-tile-sub">{GOLD[t.key].hint}</p>}
          </div>
        );
      })}
    </div>
  );
}

// ---------- therapists ----------

function GoldCell({ k, v, text }: { k: GoldKey; v: number | null; text: string }) {
  const g = goldBadge(k, v);
  if (!g) return <>{text}</>;
  return (
    <>
      <span className={`badge ${GOLD_CLASS[g]}`} title={GOLD_TEXT[g]}>
        <strong>{text}</strong>
        <span className="visually-hidden">, {GOLD_TEXT[g]}</span>
      </span>
      {g === "below" && SHORT_HINT[k] && (
        <span className="secondary" title={GOLD[k].hint}>
          {" "}
          {SHORT_HINT[k]}
        </span>
      )}
    </>
  );
}

function Therapists({ d, weeks, selected, onPick, onNotice }: { d: WeeklyPayload; weeks: WeeklyPayload | null; selected: Cached | null; onPick: (k: string) => void; onNotice: (m: string) => void }) {
  if (!selected) return <p className="secondary">No periods yet.</p>;
  const name = (pid: string) => d.names[pid] ?? (pid === "unknown" ? "No practitioner" : "Therapist");
  const rows = Object.entries(selected.therapists).sort(([a], [b]) => name(a).localeCompare(name(b)));
  const last8 = (weeks?.periods ?? []).filter((p) => p.complete).slice(0, 8).reverse();
  const trend = (pid: string, fn: (f: Figures) => number | null) => last8.map((p) => (p.therapists[pid] ? fn(p.therapists[pid]) : null));
  const withPva = d.kind !== "week";
  const cols = withPva ? THERAPIST_COLUMNS : THERAPIST_COLUMNS.slice(0, -1);
  const copyRow = async (pid: string, f: Figures) => {
    const ok = await copy(tsv(therapistCopyCells(f)));
    onNotice(ok ? `Copied ${name(pid)}'s ${selected.period.label.toLowerCase()} row (tab-separated). Paste it into their sheet.` : "Your browser didn't allow copying. Select the numbers in the table instead.");
  };
  return (
    <section className="panel" aria-labelledby="gt-ther">
      <h2 id="gt-ther">By therapist</h2>
      <div className="field">
        <label htmlFor="gt-period-pick">{d.kind === "week" ? "Week" : d.kind === "month" ? "Month" : "Quarter"}</label>
        <select id="gt-period-pick" value={selected.period.key} onChange={(e) => onPick(e.target.value)}>
          {d.periods.map((p) => (
            <option key={p.period.key} value={p.period.key}>
              {p.period.label}
              {p.complete ? "" : " (so far)"}
              {p.partialData ? " (partly in the old diary)" : ""}
            </option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <p className="secondary">No therapists with appointments or working hours in this {d.kind}.</p>
      ) : (
        <div className="table-wrap kpi-table-wrap">
          <table className="guide-table kpi-table">
            <thead>
              <tr>
                <th scope="col">Therapist</th>
                {cols.map((c) => (
                  <th scope="col" key={c}>
                    {c}
                  </th>
                ))}
                <th scope="col">Last 8 weeks</th>
                <th scope="col">
                  <span className="visually-hidden">Copy</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([pid, f]) => (
                <tr key={pid}>
                  <th scope="row">{name(pid)}</th>
                  <td className="tnum">{f.appts}</td>
                  <td className="tnum">{f.ias}</td>
                  <td className="tnum">{f.iasRebooked}</td>
                  <td className="tnum">
                    <GoldCell k="iaRebook" v={iaRebookPct(f)} text={pct(iaRebookPct(f))} />
                    {f.ias > 0 && <div className="secondary">{rebookUnder(f)}</div>}
                  </td>
                  <td className="tnum">{f.packages ?? "–"}</td>
                  <td className="tnum">{f.packages == null ? <span className="secondary">Not used yet</span> : <GoldCell k="package" v={packagePct(f)} text={pct(packagePct(f))} />}</td>
                  <td className="tnum">{f.cdnr}</td>
                  <td className="tnum">{f.dna}</td>
                  <td className="tnum">
                    <GoldCell k="cdnr" v={cdnrPct(f)} text={pct(cdnrPct(f))} />
                  </td>
                  <td className="tnum">{pct(dropOffPct(f))}</td>
                  <td className="tnum">{hours(f.availableMin)}</td>
                  <td className="tnum">{hours(f.treatingMin)}</td>
                  <td className="tnum">
                    <GoldCell k="utilisation" v={utilisationPct(f)} text={pct(utilisationPct(f))} />
                  </td>
                  {withPva && <td className="tnum">{f.pva?.value == null ? "–" : <GoldCell k="pva" v={f.pva.value} text={f.pva.value.toFixed(1)} />}</td>}
                  <td>
                    <span className="secondary">IA</span> <Spark tone="ocean" values={trend(pid, iaRebookPct)} label={`${name(pid)}: IA rebook % over the last 8 weeks`} />{" "}
                    <span className="secondary">CDNR</span> <Spark tone="coral" values={trend(pid, cdnrPct)} label={`${name(pid)}: CDNR % over the last 8 weeks`} />{" "}
                    <span className="secondary">Util.</span> <Spark tone="violet" values={trend(pid, utilisationPct)} label={`${name(pid)}: utilisation over the last 8 weeks`} />
                  </td>
                  <td>
                    <button type="button" className="kpi-link" onClick={() => copyRow(pid, f)}>
                      Copy numbers
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="kpi-conf">
        Badges against the gold standards: IA rebook {GOLD.iaRebook.standard}, package {GOLD.package.standard}, CDNR {GOLD.cdnr.standard}, utilisation {GOLD.utilisation.standard}, PVA {GOLD.pva.standard}
        (month and quarter views). Amber is close. A red IA rebook or package rate points at the initial assessment; a red CDNR or PVA at follow-ups. Copy numbers copies one therapist&apos;s row in the sheet&apos;s column order.
      </p>
      <h3>Clinic, same {d.kind}</h3>
      <GoldTiles f={selected.clinic} />
    </section>
  );
}

// ---------- settings and definitions ----------

function Settings({ d, onSaved, onError }: { d: WeeklyPayload; onSaved: (m: string) => void; onError: (m: string) => void }) {
  const [s, setS] = useState<WeeklySettings>(d.settings);
  const [ia, setIa] = useState(d.settings.iaPatterns.join("\n"));
  const [pkg, setPkg] = useState(d.settings.packagePatterns.join("\n"));
  const [busy, setBusy] = useState(false);
  const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
  const changedNames = useMemo(() => JSON.stringify([lines(ia), lines(pkg)]) !== JSON.stringify([d.settings.iaPatterns, d.settings.packagePatterns]), [ia, pkg, d.settings]);
  const set = (k: ClinicKey, field: "target" | "baseline", v: string) => setS({ ...s, targets: { ...s.targets, [k]: { ...s.targets[k], [field]: v === "" ? 0 : Number(v) } } });
  const save = async () => {
    setBusy(true);
    try {
      if (CLINIC_KEYS.some((k) => !Number.isFinite(s.targets[k].target) || !Number.isFinite(s.targets[k].baseline))) throw new Error("Targets and baselines must be numbers.");
      await call("/api/admin/weekly-numbers", { action: "settings", settings: { ...s, iaPatterns: lines(ia), packagePatterns: lines(pkg) } });
      onSaved(changedNames ? "Saved. The type names changed, so every week is worked out again on the next load." : "Saved.");
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="panel">
      <summary>
        <h2 style={{ display: "inline" }}>Settings: targets, IA and package names</h2>
      </summary>
      <div className="table-wrap kpi-table-wrap">
        <table className="guide-table kpi-table">
          <thead>
            <tr>
              <th scope="col">Number</th>
              <th scope="col">Target</th>
              <th scope="col">Baseline</th>
            </tr>
          </thead>
          <tbody>
            {CLINIC_COLUMNS.map((c) => (
              <tr key={c.key}>
                <th scope="row">
                  {c.section}: {c.label}
                  {c.lowerBetter ? " (lower is better)" : ""}
                </th>
                {(["target", "baseline"] as const).map((field) => (
                  <td key={field}>
                    <input aria-label={`${c.label} ${field}`} inputMode="decimal" value={String(s.targets[c.key][field])} onChange={(e) => set(c.key, field, e.target.value)} style={{ maxWidth: "6rem" }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="field">
        <label htmlFor="gt-ia">Initial assessment (IA) appointment types: one per line, matched anywhere in the type name, not case-sensitive (a regular expression: ^ means “starts with”)</label>
        <textarea id="gt-ia" rows={3} value={ia} onChange={(e) => setIa(e.target.value)} />
      </div>
      {d.check && (
        <p className="kpi-conf">
          Types counted as IAs at the last read of Cliniko: {d.check.iaTypes.length ? d.check.iaTypes.join(", ") : "none: check the list above"}.
        </p>
      )}
      <div className="field">
        <label htmlFor="gt-pkg">Package / plan of care: appointment types or billable items named like this, one per line</label>
        <textarea id="gt-pkg" rows={2} value={pkg} onChange={(e) => setPkg(e.target.value)} />
      </div>
      {d.check && <p className="kpi-conf">Found in Cliniko: {d.check.packageNames.length ? d.check.packageNames.join(", ") : "none, so packages show as “Not used yet”"}.</p>}
      <div className="row-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
    </details>
  );
}

function Definitions() {
  return (
    <section className="panel" aria-labelledby="gt-defs">
      <h2 id="gt-defs">How these are worked out</h2>
      <dl className="kpi-defs">
        {DEFINITIONS.map((x) => (
          <div key={x.label}>
            <dt>{x.label}</dt>
            <dd>{x.text}</dd>
          </div>
        ))}
      </dl>
      <h3>Gold standards (from the practice-coaching course the owners follow)</h3>
      <ul>
        {(Object.keys(GOLD) as GoldKey[]).map((k) => (
          <li key={k}>
            <strong>{GOLD[k].label}:</strong> {GOLD[k].standard}. {GOLD[k].hint}
          </li>
        ))}
      </ul>
      <p className="kpi-conf">A bad week is not always a pattern: check the month and quarter views before reading a dip as a trend.</p>
    </section>
  );
}
