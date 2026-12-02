"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Notice } from "@/components/Brand";
import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { RENT_MODEL_BADGE, RentRulesSummary, downloadStatement, previewStatement } from "@/components/dashboard/RentRules";
import { defaultStatementMonth, isFixedModel, monthName, shortDay, type Line } from "@/core/rent-statement";
import { periodMonthFor, periodRange } from "@/core/rent-rules";
import type { StatementRow, StatementsReport } from "@/demo/server/rent";

/**
 * Rent statements (24 Nov 2026): each self-employed therapist's monthly statement, worked out from Cliniko the way the
 * clinic's old rent tool did, with a Preview, Edit, Download and Send per therapist. Nothing is sent automatically.
 * Owners and super admins only. Demo: the PDFs are drawn in the browser (lib/rent-pdf.ts), and Send puts the email in
 * the demo Inbox instead of sending it.
 */
export default function RentStatementsPage() {
  return (
    <StaffGate permission="kpis:view" title="Rent statements">
      {() => <Statements />}
    </StaffGate>
  );
}

const money = (minor: number) => `€${(minor / 100).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ratePct = (f: number) => `${Math.round(f * 1000) / 10}%`;
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const periodText = (m: string) => {
  const r = periodRange(m);
  return `${shortDay(r.fromDay)} – ${shortDay(r.toDay)}`;
};

/** The running period and the 11 before it; the page opens on the one just ended (from the 29th, the one ending on the 28th). */
function periods(today: string) {
  const [y, m] = periodMonthFor(today).split("-").map(Number);
  return { open: defaultStatementMonth(today), list: Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 15)).toISOString().slice(0, 7)) };
}

async function post(body: unknown) {
  const res = await fetch("/api/admin/rent-statements", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || "Something went wrong. Try again."), { needs: json.needs as string | undefined });
  return json;
}

type Toast = { tone: "good" | "bad"; text: string } | null;

function Statements() {
  const today = useMemo(() => todayDublin(), []);
  const { open: first, list } = useMemo(() => periods(today), [today]);
  const [month, setMonth] = useState(first);
  const [d, setD] = useState<StatementsReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [sending, setSending] = useState<string | null>(null);
  const wanted = useRef(month);
  const [ask, confirmDialog] = useConfirm();

  const load = useCallback(async (m: string, recalc = false) => {
    wanted.current = m;
    setBusy(true);
    setError("");
    try {
      const j = recalc ? await post({ action: "recalculate", month: m }) : await fetch(`/api/admin/rent-statements?month=${m}`, { cache: "no-store" }).then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(json.error || "Couldn't load the statements.");
        return json;
      });
      if (wanted.current === m) setD(j.data);
    } catch (e: any) {
      if (wanted.current === m) setError(e.message);
    } finally {
      if (wanted.current === m) setBusy(false);
    }
  }, []);
  useEffect(() => {
    setD(null);
    load(month);
  }, [month, load]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const send = async (r: StatementRow) => {
    if (!r.email) return setToast({ tone: "bad", text: `There's no email for ${r.name}. Add one under Change rules.` });
    const ok = await ask({
      title: `Send ${r.name}'s statement?`,
      message: `Send ${r.name}'s ${monthName(month).split(" ")[0]} statement (${money(r.view.calc.totalMinor)}) to ${r.email}?`,
      confirmLabel: "Send",
    });
    if (!ok) return;
    const confirm = { confirmResend: false, confirmUninvoiced: false };
    setSending(r.key);
    try {
      for (let i = 0; i < 3; i++) {
        try {
          const j = await post({ action: "send", month, key: r.key, ...confirm });
          setToast({ tone: "good", text: `Sent ${r.name}'s statement (${j.total}) to ${j.to}. In the demo it went to the Inbox instead.` });
          await load(month);
          // Demo: open the Inbox on the email that "went", attachment and all.
          window.dispatchEvent(new CustomEvent("demo-inbox", { detail: j.outboxId }));
          return;
        } catch (e: any) {
          if (
            (e.needs === "resend" || e.needs === "uninvoiced") &&
            (await ask({ title: e.needs === "resend" ? "Already sent" : "Appointments not invoiced", message: e.message, confirmLabel: e.needs === "resend" ? "Send again" : "Send anyway" }))
          ) {
            if (e.needs === "resend") confirm.confirmResend = true;
            else confirm.confirmUninvoiced = true;
            continue;
          }
          if (e.needs) return; // they said no
          throw e;
        }
      }
    } catch (e: any) {
      setToast({ tone: "bad", text: `${r.name}'s statement wasn't sent: ${e.message}` });
    } finally {
      setSending(null);
    }
  };

  const due = d?.rows.filter((r) => !r.noStatement) ?? [];
  const off = d?.rows.filter((r) => r.noStatement) ?? [];
  const isRunning = !!d && d.toDay >= today;
  const totalDue = due.reduce((s, r) => s + r.view.calc.totalMinor, 0);

  return (
    <DashboardShell
      title="Rent statements"
      lede="Each therapist's monthly statement, worked out from Cliniko the way the old rent tool did. Check each one, then send it with its own Send button. Nothing is ever sent automatically."
    >
      {confirmDialog}
      <div className="stack-5 tstats rent">
        <div className="tstats-bar">
          <div className="field">
            <label htmlFor="rent-month">Period</label>
            <select id="rent-month" value={month} onChange={(e) => setMonth(e.target.value)}>
              {list.map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}: {periodText(m)}
                  {periodRange(m).toDay >= today ? " (so far)" : ""}
                </option>
              ))}
            </select>
          </div>
          {d && (
            <p className="kpi-updated">
              Figures from Cliniko {fmtWhen(d.computedAt)} ·{" "}
              <button className="kpi-link" disabled={busy} onClick={() => load(month, true)}>
                {busy ? "Recalculating…" : "Recalculate"}
              </button>
            </p>
          )}
        </div>

        <div role="status" aria-live="polite">
          {toast && (
            <div className={`rent-toast ${toast.tone === "good" ? "is-good" : "is-bad"}`}>
              <span>{toast.text}</span>
              <button className="kpi-link" onClick={() => setToast(null)}>
                Close
              </button>
            </div>
          )}
        </div>
        {error && (
          <Notice tone="error">
            <p>{error}</p>
          </Notice>
        )}
        {!d && !error && <p className="secondary">Reading the period from Cliniko. The first look at a period can take up to a minute…</p>}

        {d && (
          <>
            {isRunning && (
              <Notice tone="info" quiet>
                <p>This period runs to {shortDay(d.toDay)}, so these are the figures so far. Statements are ready to send from the 29th.</p>
              </Notice>
            )}
            {(d.notes.length > 0 || d.withoutRules.length > 0) && (
              <Notice title="Worth knowing">
                {d.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
                {d.withoutRules.length > 0 && <p>Sessions in Cliniko but no rent rules yet: {d.withoutRules.join(", ")}.</p>}
              </Notice>
            )}

            <section className="panel" aria-labelledby="rent-all">
              <h2 id="rent-all">
                {d.label}: {shortDay(d.fromDay)} – {shortDay(d.toDay)}
              </h2>
              {due.length === 0 ? (
                <p className="secondary">No therapists with rent rules yet.</p>
              ) : (
                <div className="table-wrap kpi-table-wrap">
                  <table className="guide-table kpi-table rent-table">
                    <thead>
                      <tr>
                        <th scope="col">Therapist</th>
                        <th scope="col">Model</th>
                        <th scope="col">Patients</th>
                        <th scope="col">Billed</th>
                        <th scope="col">Rent due</th>
                        <th scope="col">Not invoiced</th>
                        <th scope="col">Status</th>
                        <th scope="col">
                          <span className="visually-hidden">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {due.map((r) => (
                        <SummaryRow key={r.key} r={r} open={openKey === r.key} onToggle={() => setOpenKey(openKey === r.key ? null : r.key)} onSend={() => send(r)} sending={sending === r.key} />
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row" colSpan={4}>
                          Total
                        </th>
                        <td className="tnum">
                          <strong>{money(totalDue)}</strong>
                        </td>
                        <td colSpan={3} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {d.rows
              .filter((r) => r.key === openKey)
              .map((r) => (
                <StatementPanel
                  key={`${r.key}:${r.edit?.updatedAt ?? ""}:${r.rules.updatedAt ?? ""}`}
                  r={r}
                  month={month}
                  onChanged={async (msg) => {
                    setToast({ tone: "good", text: msg });
                    await load(month);
                  }}
                  onError={(m) => setToast({ tone: "bad", text: m })}
                />
              ))}

            {off.length > 0 && (
              <section className="panel rent-off" aria-labelledby="rent-off">
                <h2 id="rent-off">No monthly statement</h2>
                <ul className="rent-off-list">
                  {off.map((r) => (
                    <li key={r.key}>
                      <button className="kpi-link" aria-expanded={openKey === r.key} onClick={() => setOpenKey(openKey === r.key ? null : r.key)}>
                        {r.name}
                      </button>{" "}
                      <span className="secondary">
                        {RENT_MODEL_BADGE[r.view.calc.rentModel]} · {r.sessions} session{r.sessions === 1 ? "" : "s"} this period
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="kpi-conf">Switched off under their rules (not working at the moment, or paying a flat direct debit).</p>
              </section>
            )}

            <section className="panel" aria-labelledby="rent-defs">
              <h2 id="rent-defs">How these are worked out</h2>
              <ul className="kpi-defs">
                <li><strong>Sessions and billed:</strong> invoices in the clinic&apos;s Cliniko business for the therapist, by the appointment&apos;s day (or the invoice date if it isn&apos;t linked to one). Billed is the invoice total, paid or not, less credit notes. €0 invoices aren&apos;t sessions. (In the demo the invoices are made up.)</li>
                <li><strong>Capacity:</strong> patients ÷ max patients, rounded to a whole % (75.6% is 76%). The weekday rate is the tier it falls in, both ends included (0–45, 46–65…).</li>
                <li><strong>Rent:</strong> each day type&apos;s billed × its rate, then the rent cap and minimum retainer (revenue models only), then machine fees, itemised lines and adjustments.</li>
                <li><strong>Not invoiced:</strong> appointments attended so far (not cancelled, not did-not-arrive) with no invoice in Cliniko. Online bookings are paid through Stripe, so if one isn&apos;t invoiced in Cliniko it drops out of billed and the rent comes out low. Invoice them in Cliniko, then press Recalculate.</li>
                <li><strong>Room rental:</strong> each booking of a treatment room is a line: more than 5 hours in a day is the full-day rate, 5 hours or less the half-day rate.</li>
                <li><strong>Sent statements are frozen:</strong> what was sent, to whom and when is kept exactly, whatever changes in Cliniko later.</li>
              </ul>
            </section>
          </>
        )}
      </div>
    </DashboardShell>
  );
}

function statusText(r: StatementRow) {
  const last = r.sent?.sends.at(-1);
  if (last) return `Sent ${fmtWhen(last.at)} by ${last.by.replace(/ \(.*\)$/, "")} to ${last.to}`;
  return r.status === "edited" ? "Edited" : "Draft";
}

function SummaryRow({ r, open, onToggle, onSend, sending }: { r: StatementRow; open: boolean; onToggle: () => void; onSend: () => void; sending: boolean }) {
  const c = r.view.calc;
  const missing = r.uninvoiced?.length ?? 0;
  // One line per kind of day, so the table fits beside the sidebar.
  const billed = c.lines.length
    ? c.lines.map((l, i) => (
        <span key={l.kind} className="rent-billed">
          {i > 0 && <br />}
          {money(l.billedMinor)} <span className="secondary">{{ weekday: "wkday", saturday: "Sat", sunday: "Sun", bankHoliday: "BH" }[l.kind]}</span>
        </span>
      ))
    : "–";
  return (
    <tr className={open ? "is-open" : undefined}>
      <th scope="row">
        <button className="kpi-link" aria-expanded={open} aria-controls={`rent-${r.key}`} onClick={onToggle}>
          {r.name}
        </button>
      </th>
      <td>{RENT_MODEL_BADGE[c.rentModel]}</td>
      <td className="tnum">
        {c.capacityModel ? (
          c.hasCapacity ? (
            <>
              {c.patients} / {c.maxPatients} · {c.capacityPct}%
              <br />
              <span className="secondary">
                {c.tiers[c.tierIndex!].min}–{c.tiers[c.tierIndex!].max}% · {ratePct(c.weekdayPct)}
              </span>
            </>
          ) : (
            <>
              {c.patients} <span className="secondary">(no max set)</span>
            </>
          )
        ) : (
          r.sessions || "–"
        )}
      </td>
      <td className="tnum">{billed}</td>
      <td className="tnum">
        <strong>{money(c.totalMinor)}</strong>
      </td>
      <td>
        {c.rentModel === "room_rental" || !r.practitionerId ? <span className="secondary">–</span> : r.uninvoiced == null ? <span className="secondary">Not checked</span> : missing ? <span className="badge is-warn">{missing} not invoiced</span> : <span className="badge is-good">All invoiced</span>}
      </td>
      <td>
        <span className={r.sent ? "badge is-good" : r.status === "edited" ? "badge" : "secondary"}>{statusText(r)}</span>
        {r.changedSinceSent && <span className="badge is-warn">Changed since sent</span>}
      </td>
      <td>
        <div className="row-actions rent-actions">
          <button className="kpi-link" onClick={() => previewStatement(r.view)}>
            Preview
          </button>
          <button className="kpi-link" onClick={onToggle}>
            Edit
          </button>
          <button className="kpi-link" onClick={() => downloadStatement(r.view, r.filename)}>
            Download
          </button>
          <button className="btn btn-primary" disabled={sending || !r.email} onClick={onSend} title={r.email ? `Send to ${r.email}` : "No email set"}>
            {sending ? "Sending…" : r.sent ? "Send again" : "Send"}
          </button>
        </div>
      </td>
    </tr>
  );
}

/** `key`: a line pre-filled from Cliniko (kept with it when edited); `fromCliniko`/`edited` for the tag. */
type LineDraft = { label: string; amount: string; key?: string; fromCliniko?: boolean; edited?: boolean };
const toDrafts = (l: (Line & { key?: string; source?: "cliniko"; edited?: boolean })[]): LineDraft[] =>
  l.map((x) => ({ label: x.label, amount: (x.amountMinor / 100).toFixed(2), key: x.key, fromCliniko: x.source === "cliniko", edited: x.edited }));

function StatementPanel({ r, month, onChanged, onError }: { r: StatementRow; month: string; onChanged: (msg: string) => Promise<void>; onError: (m: string) => void }) {
  const c = r.view.calc;
  const [itemised, setItemised] = useState<LineDraft[]>(toDrafts(r.lines));
  const [adjustments, setAdjustments] = useState<LineDraft[]>(toDrafts(r.edit?.adjustments ?? []));
  const [override, setOverride] = useState(r.edit?.patientsOverride != null ? String(r.edit.patientsOverride) : "");
  const [reason, setReason] = useState(r.edit?.overrideReason ?? "");
  const [invoiceDay, setInvoiceDay] = useState(r.view.invoiceDay);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const parse = (rows: LineDraft[], kind: "itemised" | "adjustment"): (Line & { key?: string })[] | string => {
    const out: (Line & { key?: string })[] = [];
    for (const l of rows) {
      if (!l.label.trim() && !l.amount.trim()) continue;
      const n = Number(l.amount.replace(/[€,\s]/g, ""));
      if (!l.label.trim()) return `Give every ${kind === "itemised" ? "itemised line" : "adjustment"} a description.`;
      if (!Number.isFinite(n)) return `“${l.label}”: the amount should be a number, like 80 or -25.50.`;
      if (kind === "itemised" && n < 0) return "Itemised lines can't be negative. Use an adjustment for a credit.";
      out.push({ label: l.label.trim(), amountMinor: Math.round(n * 100), ...(l.key ? { key: l.key } : {}) });
    }
    return out;
  };

  const save = async () => {
    setProblem("");
    const it = parse(itemised, "itemised");
    const adj = parse(adjustments, "adjustment");
    if (typeof it === "string") return setProblem(it);
    if (typeof adj === "string") return setProblem(adj);
    const po = override.trim() === "" ? null : Number(override);
    if (po != null && !(Number.isInteger(po) && po >= 0 && po <= 5000)) return setProblem("Patients seen should be a whole number.");
    if (po != null && !reason.trim()) return setProblem("Say why the number of patients is being changed.");
    setBusy(true);
    try {
      await post({ action: "edit", month, key: r.key, edit: { itemised: it, adjustments: adj, patientsOverride: po, overrideReason: po == null ? "" : reason, invoiceDay: invoiceDay || null } });
      await onChanged(`Saved ${r.name}'s statement.`);
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const copyLast = async () => {
    try {
      const j = await post({ action: "copy-last", month, key: r.key });
      if (!j.lines.length) return onError(`No itemised lines on ${r.name}'s last statement.`);
      setItemised([...itemised.filter((l) => l.label.trim() || l.amount.trim()), ...toDrafts(j.lines)]);
      setProblem("Copied last month's lines. Change the dates in each description before saving.");
    } catch (e: any) {
      onError(e.message);
    }
  };
  const testCopy = async () => {
    try {
      const j = await post({ action: "test", month, key: r.key });
      await onChanged(`Sent a test copy of ${r.name}'s statement to ${j.to}. It isn't marked as sent.`);
    } catch (e: any) {
      onError(e.message);
    }
  };

  const missingAuto = r.autoLines.filter((a) => !itemised.some((l) => l.key === a.key));
  const lineEditor = (rows: LineDraft[], set: (l: LineDraft[]) => void, kind: "itemised" | "adjustment") => (
    <div className="rent-lines">
      {rows.map((l, i) => (
        <div className="field-row" key={i}>
          <div className="field rent-line-label">
            <label htmlFor={`${kind}-l-${r.key}-${i}`}>
              Description
              {l.fromCliniko && <span className={`badge ${l.edited ? "is-warn" : ""} rent-line-tag`}>{l.edited ? "From Cliniko, edited" : "From Cliniko"}</span>}
            </label>
            <input id={`${kind}-l-${r.key}-${i}`} value={l.label} onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, label: e.target.value, edited: x.fromCliniko || undefined } : x)))} />
          </div>
          <div className="field rent-line-amount">
            <label htmlFor={`${kind}-a-${r.key}-${i}`}>{kind === "itemised" ? "Amount (€)" : "Amount (€, minus for a credit)"}</label>
            <input id={`${kind}-a-${r.key}-${i}`} inputMode="decimal" value={l.amount} onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value, edited: x.fromCliniko || undefined } : x)))} />
          </div>
          <button type="button" className="btn btn-secondary tstat-remove" aria-label={`Remove line ${i + 1}`} onClick={() => set(rows.filter((_, j) => j !== i))}>
            Remove
          </button>
        </div>
      ))}
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={() => set([...rows, { label: "", amount: "" }])}>
          {kind === "itemised" ? "Add a line" : "Add an adjustment"}
        </button>
        {kind === "itemised" && (
          <button type="button" className="btn btn-secondary" onClick={copyLast}>
            Copy last month&apos;s lines
          </button>
        )}
        {kind === "itemised" && missingAuto.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => set([...rows, ...toDrafts(missingAuto)])}>
            Put back {missingAuto.length} line{missingAuto.length === 1 ? "" : "s"} from Cliniko
          </button>
        )}
      </div>
    </div>
  );

  return (
    <section className="panel tstmt" id={`rent-${r.key}`} aria-labelledby={`rent-h-${r.key}`}>
      <header className="tstmt-head">
        <div>
          <h2 id={`rent-h-${r.key}`}>{r.name}</h2>
          <p className="secondary">
            {money(c.totalMinor)} · {statusText(r)}
            {r.email ? ` · statements go to ${r.email}` : " · no email set"}
          </p>
        </div>
        <span className="tstmt-badge">{RENT_MODEL_BADGE[c.rentModel]}</span>
      </header>

      {r.changedSinceSent && (
        <Notice title="Changed since it was sent">
          <p>The figures or edits have changed since this statement was sent. The sent one stays as it was; send again to replace it.</p>
          <p>
            <button className="kpi-link" onClick={() => r.sent && previewStatement(r.sent.view)}>
              See the statement as sent
            </button>
          </p>
        </Notice>
      )}

      {(r.uninvoiced?.length ?? 0) > 0 && (
        <div className="tstmt-block">
          <h3 className="tstmt-label">Attended but not invoiced in Cliniko ({r.uninvoiced!.length})</h3>
          <div className="table-wrap kpi-table-wrap">
            <table className="guide-table kpi-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Appointment</th>
                  <th scope="col">Price</th>
                </tr>
              </thead>
              <tbody>
                {r.uninvoiced!.map((a) => (
                  <tr key={a.id}>
                    <td>{shortDay(a.day)}</td>
                    <td>{a.initials}</td>
                    <td>{a.type}</td>
                    <td className="tnum">{a.priceMinor == null ? "–" : money(a.priceMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="secondary tstmt-note">These aren&apos;t in billed, so the rent leaves them out. Invoice them in Cliniko, then press Recalculate at the top.</p>
        </div>
      )}
      {r.zeroInvoices > 0 && <p className="secondary">Also {r.zeroInvoices} invoice{r.zeroInvoices === 1 ? "" : "s"} for €0 this period, not counted as sessions.</p>}

      <div className="tstmt-block">
        <h3 className="tstmt-label">Edit this statement</h3>
        {c.rentModel === "room_rental" && (
          <p className="field-hint">Lines marked &ldquo;From Cliniko&rdquo; are filled in from their room bookings. Change or remove any; your changes and any lines you add stay when you Recalculate.</p>
        )}
        {(isFixedModel(c.rentModel) || itemised.length > 0) && (
          <fieldset className="field">
            <legend className="label">Itemised charges</legend>
            <p className="field-hint">Room hire and the like, one line each with its date, as on the statement (e.g. “November 3rd Full Day Rate (9 - 3PM)”).</p>
            {lineEditor(itemised, setItemised, "itemised")}
          </fieldset>
        )}
        {!isFixedModel(c.rentModel) && itemised.length === 0 && (
          <p>
            <button type="button" className="kpi-link" onClick={() => setItemised([{ label: "", amount: "" }])}>
              Add an itemised charge
            </button>
          </p>
        )}
        <fieldset className="field">
          <legend className="label">Manual adjustments</legend>
          <p className="field-hint">Credits or extra charges, with a reason. They print in their own section on the statement.</p>
          {lineEditor(adjustments, setAdjustments, "adjustment")}
        </fieldset>
        {c.capacityModel && (
          <div className="field-row">
            <div className="field">
              <label htmlFor={`po-${r.key}`}>Patients seen (instead of {r.sessions})</label>
              <p className="field-hint">Changes capacity and the tier only, never the billed amounts.</p>
              <input id={`po-${r.key}`} inputMode="numeric" value={override} onChange={(e) => setOverride(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={`pr-${r.key}`}>Why</label>
              <input id={`pr-${r.key}`} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor={`d-${r.key}`}>Date on the statement</label>
          <input id={`d-${r.key}`} type="date" value={invoiceDay} onChange={(e) => setInvoiceDay(e.target.value)} />
        </div>
        {problem && (
          <Notice tone={problem.startsWith("Copied") ? "info" : "error"}>
            <p>{problem}</p>
          </Notice>
        )}
        <div className="actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save statement"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => previewStatement(r.view)}>
            Preview
          </button>
          <button type="button" className="btn btn-secondary" onClick={testCopy}>
            Email a test copy to me
          </button>
        </div>
        {r.edit?.updatedAt && (
          <p className="field-hint">
            Last edited {fmtWhen(r.edit.updatedAt)}
            {r.edit.updatedBy ? ` by ${r.edit.updatedBy}` : ""}.
          </p>
        )}
      </div>

      {r.sent && r.sent.sends.length > 0 && (
        <div className="tstmt-block">
          <h3 className="tstmt-label">Sent</h3>
          <ul className="kpi-defs">
            {r.sent.sends.map((s) => (
              <li key={s.at}>
                {fmtWhen(s.at)}: {money(s.totalMinor)} to {s.to}, by {s.by}
              </li>
            ))}
          </ul>
          <p>
            <button className="kpi-link" onClick={() => r.sent && downloadStatement(r.sent.view, r.sent.filename)}>
              Download the statement as sent
            </button>
          </p>
        </div>
      )}

      <details className="tstat-panel tstmt-rules">
        <summary>{r.name.split(" ")[0]}&apos;s rules</summary>
        <RentRulesSummary rules={r.rules} />
      </details>
    </section>
  );
}

