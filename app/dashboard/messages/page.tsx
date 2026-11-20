"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Notice } from "@/components/Brand";
import { DashboardShell, StaffGate } from "@/components/dashboard/staff";
import type { CallMessageOut } from "@/lib/messages";

/**
 * Call messages (13 Nov 2026): the messages the clinic's answering service takes and emails in, one shared list for
 * reception, owners and super admins. Tick Done when handled; Undo puts it back. Done ones stay 90 days
 * (production: lib/messages.ts; demo: demo/server/routes/messages.ts).
 */
export default function MessagesPage() {
  return (
    <StaffGate permission="messages:use" title="Call messages">
      {() => <Messages />}
    </StaffGate>
  );
}

type Status = "open" | "done";
type Data = { status: Status; messages: CallMessageOut[]; openCount: number };

const TITLE = "Call messages";
const MAX_NOTE = 200;

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "That didn't work. Try again.");
  return json;
}

/** "12 Nov 08:29", Irish time. */
function when(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value])
  );
  return `${p.day} ${p.month} ${p.hour}:${p.minute}`;
}
const callerOf = (m: CallMessageOut) => m.callerName ?? (m.parsed ? "Caller's name not given" : "Call message");
const telHref = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? `tel:${digits}` : null;
};
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function Messages() {
  const [tab, setTab] = useState<Status>("open");
  const [data, setData] = useState<Data | null>(null);
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState<CallMessageOut | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = { open: useRef<HTMLButtonElement>(null), done: useRef<HTMLButtonElement>(null) };
  const listRef = useRef<HTMLOListElement>(null);

  const load = useCallback(async (s: Status) => {
    try {
      const d: Data = await call(`/api/staff/messages?status=${s}`, "GET");
      setData(d);
      setOpenCount(d.openCount);
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    setData(null);
    load(tab);
  }, [tab, load]);
  useEffect(() => () => void (undoTimer.current && clearTimeout(undoTimer.current)), []);

  const done = async (m: CallMessageOut, note: string) => {
    const list = data?.messages ?? [];
    const i = list.findIndex((x) => x.id === m.id);
    // Show it done at once; the server catches up.
    setData((d) => (d ? { ...d, messages: d.messages.filter((x) => x.id !== m.id) } : d));
    setOpenCount((c) => (c == null ? c : Math.max(0, c - 1)));
    setBusy(m.id);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(m);
    undoTimer.current = setTimeout(() => setUndo(null), 10_000);
    setStatus(`Done: message from ${callerOf(m)}.`);
    // Focus the next message's heading (never its Done button, so a double tap can't tick two).
    const next = list[i + 1] ?? list[i - 1];
    requestAnimationFrame(() => {
      const target = next && listRef.current?.querySelector<HTMLElement>(`[data-heading="${next.id}"]`);
      (target ?? tabRefs.open.current)?.focus();
    });
    try {
      await call(`/api/staff/messages/${m.id}`, "PATCH", note.trim() ? { done: true, note: note.trim() } : { done: true });
    } catch (e: any) {
      setUndo(null);
      setStatus("");
      setError(e.message);
      await load(tab);
    } finally {
      setBusy(null);
    }
  };

  const notDone = async (m: CallMessageOut, from: "toast" | "list") => {
    setBusy(m.id);
    if (from === "toast") {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndo(null);
    }
    try {
      await call(`/api/staff/messages/${m.id}`, "PATCH", { done: false });
      setStatus(`Back on the open list: message from ${callerOf(m)}.`);
      await load(tab);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next: Status = e.key === "Home" ? "open" : e.key === "End" ? "done" : tab === "open" ? "done" : "open";
    setTab(next);
    tabRefs[next].current?.focus();
  };

  return (
    <DashboardShell title={TITLE} lede="Messages the answering service took for the clinic. Press Done once you've dealt with one.">
      <div className="stack-5 cm-page">
        <p className="visually-hidden" role="status" aria-live="polite">
          {status}
        </p>
        {error && (
          <Notice tone="error">
            <p>{error}</p>
          </Notice>
        )}
        {undo && (
          <div className="tasks-undo cm-undo">
            <span>Done: {callerOf(undo)}</span>
            <button className="btn btn-secondary" disabled={busy === undo.id} onClick={() => notDone(undo, "toast")}>
              Undo
            </button>
          </div>
        )}

        <div className="cm-tabs" role="tablist" aria-label="Which messages">
          {(["open", "done"] as const).map((s) => (
            <button
              key={s}
              ref={tabRefs[s]}
              id={`cm-tab-${s}`}
              type="button"
              role="tab"
              className="cm-tab"
              aria-selected={tab === s}
              aria-controls="cm-panel"
              tabIndex={tab === s ? 0 : -1}
              onClick={() => setTab(s)}
              onKeyDown={onTabKey}
            >
              {s === "open" ? `Open${openCount != null ? ` (${openCount})` : ""}` : "Done"}
            </button>
          ))}
        </div>

        <div id="cm-panel" role="tabpanel" aria-labelledby={`cm-tab-${tab}`}>
          {!data ? (
            !error && <p className="secondary">Loading…</p>
          ) : data.messages.length === 0 ? (
            <p className="secondary cm-empty">{tab === "open" ? "No open messages. All handled." : "Nothing done in the last 90 days."}</p>
          ) : (
            <>
              {tab === "done" && <p className="secondary">Done in the last 90 days. They're deleted 90 days after Done.</p>}
              <ol className="cm-list" ref={listRef}>
                {data.messages.map((m) => (
                  <MessageCard key={m.id} m={m} busy={busy === m.id} onDone={(note) => done(m, note)} onNotDone={() => notDone(m, "list")} />
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

function MessageCard({ m, busy, onDone, onNotDone }: { m: CallMessageOut; busy: boolean; onDone: (note: string) => void; onNotDone: () => void }) {
  const [note, setNote] = useState("");
  const tel = m.phone ? telHref(m.phone) : null;
  const files = m.attachmentNames.length;
  return (
    <li className="panel cm-card" aria-labelledby={`cm-h-${m.id}`}>
      {m.forLine && <p className="cm-for">For: {m.forLine}</p>}
      <h2 className="cm-caller" id={`cm-h-${m.id}`} data-heading={m.id} tabIndex={-1}>
        {callerOf(m)}
      </h2>
      {!m.parsed && <span className="badge is-warn">Couldn&apos;t read the fields — showing the email text</span>}
      {(m.phone || m.email || m.company || m.reference) && (
        <ul className="cm-fields">
          {m.phone && <li>{tel ? <a href={tel}>{m.phone}</a> : m.phone}</li>}
          {m.email && <li>{looksLikeEmail(m.email) ? <a href={`mailto:${m.email}`}>{m.email}</a> : m.email}</li>}
          {m.company && <li>Company: {m.company}</li>}
          {m.reference && <li>Reference: {m.reference}</li>}
        </ul>
      )}
      <p className="cm-message">{m.message || <span className="secondary">(No message)</span>}</p>
      <p className="cm-meta">
        {m.takenBy ? `Taken by ${m.takenBy} · ` : ""}
        {m.takenAt ? when(m.takenAt) : `Received ${when(m.receivedAt)}`}
      </p>
      {files > 0 && (
        <p className="cm-meta">
          {files === 1 ? "1 attachment" : `${files} attachments`} in the original email ({m.attachmentNames.join(", ")})
        </p>
      )}

      {m.doneAt ? (
        <div className="cm-done">
          <p className="cm-meta">
            ✓ Done by {m.doneByName ?? "someone"} · {when(m.doneAt)}
          </p>
          {m.note && <p className="cm-note">Note: {m.note}</p>}
          <button className="btn btn-secondary" disabled={busy} onClick={onNotDone}>
            Not done
          </button>
        </div>
      ) : (
        <div className="cm-actions">
          <div className="field cm-note-field">
            <label htmlFor={`cm-note-${m.id}`}>Note (optional)</label>
            <input id={`cm-note-${m.id}`} value={note} maxLength={MAX_NOTE} autoComplete="off" placeholder="e.g. Rang back, booked Tue" onChange={(e) => setNote(e.target.value)} />
          </div>
          <button className="btn btn-primary" disabled={busy} onClick={() => onDone(note)}>
            Done<span className="visually-hidden">: message from {callerOf(m)}</span>
          </button>
        </div>
      )}
    </li>
  );
}
