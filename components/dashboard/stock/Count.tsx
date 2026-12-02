"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Notice } from "@/components/Brand";
import { DashLink } from "@/components/dashboard/hq";
import { CheckMark, Photo, StockPage, post, useStock, useToast, type ItemView } from "./shared";
import { toBase, type StockRole } from "@/core/stock";
import type { Difference } from "@/demo/server/stock";

/** Where a paused count is, on this phone only (the counts themselves are saved on the server after every item). */
const RESUME_KEY = "northbank-stock-count";
type Resume = { sessionId: string; ids: string[]; index: number };
const readResume = (): Resume | null => {
  try {
    return JSON.parse(localStorage.getItem(RESUME_KEY) ?? "null");
  } catch {
    return null;
  }
};
const writeResume = (r: Resume | null) => {
  try {
    if (r) localStorage.setItem(RESUME_KEY, JSON.stringify(r));
    else localStorage.removeItem(RESUME_KEY);
  } catch {}
};

/**
 * Count mode: full screen, phone-first. Each item is saved the moment you move on, so being called away
 * mid-count loses nothing. Boxes | units, "Same as last time", 64px buttons; at the end, only big differences.
 */
export function Count({ role, name }: { role: StockRole; name: string }) {
  const { data, error, reload } = useStock();
  const [run, setRun] = useState<Resume | null>(null);
  const [resume, setResume] = useState<Resume | null>(null);
  const [review, setReview] = useState<Difference[] | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const toast = useToast();
  useEffect(() => setResume(readResume()), []);
  const items = useMemo(() => data?.items ?? [], [data]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const sets = {
    unknown: items.filter((i) => !i.lastCount),
    flagged: items.filter((i) => i.flag),
    all: items,
  };

  const start = async (list: ItemView[]) => {
    try {
      const s = await post<{ id: string }>("/api/staff/stock/count", { action: "start", itemIds: list.map((i) => i.id) });
      const r = { sessionId: s.id, ids: list.map((i) => i.id), index: 0 };
      writeResume(r);
      setRun(r);
      setReview(null);
      setDone(null);
    } catch (e: any) {
      toast({ message: e.message });
    }
  };
  const finish = async (r: Resume) => {
    try {
      const j = await post<{ differences: Difference[] }>("/api/staff/stock/count", { action: "finish", sessionId: r.sessionId });
      writeResume(null);
      setRun(null);
      reload();
      if (j.differences.length) setReview(j.differences);
      else setDone(r.ids.length);
    } catch (e: any) {
      toast({ message: e.message });
    }
  };

  return (
    <StockPage title="Count stock" role={role}>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      {!data && !error && <p className="stock-muted">Loading…</p>}
      {data && !run && !review && done === null && (
        <section className="stock-panel stock-stack" aria-labelledby="count-h">
          <h2 id="count-h">Start a quick count</h2>
          <p className="stock-muted">Each item is saved as you go. About 10 seconds an item.</p>
          {resume && resume.ids.every((id) => byId.has(id)) && (
            <button type="button" className="stock-btn stock-btn-primary stock-btn-big" onClick={() => setRun(resume)}>
              Carry on: item {resume.index + 1} of {resume.ids.length}
            </button>
          )}
          {items.length === 0 ? (
            <p>Nothing to count yet.</p>
          ) : (
            <div className="stock-stack">
              {sets.unknown.length > 0 && (
                <button type="button" className="stock-btn stock-btn-big" onClick={() => start(sets.unknown)}>
                  Not counted yet ({sets.unknown.length})
                </button>
              )}
              {sets.flagged.length > 0 && (
                <button type="button" className="stock-btn stock-btn-big" onClick={() => start(sets.flagged)}>
                  Flagged running low or out ({sets.flagged.length})
                </button>
              )}
              <button type="button" className="stock-btn stock-btn-big" onClick={() => start(sets.all)}>
                Everything ({sets.all.length})
              </button>
            </div>
          )}
        </section>
      )}
      {run && (
        <Counting
          run={run}
          items={run.ids.map((id) => byId.get(id)).filter((i): i is ItemView => !!i)}
          onMove={(index) => {
            const r = { ...run, index };
            writeResume(r);
            setRun(r);
          }}
          onPause={() => setRun(null)}
          onFinish={() => finish(run)}
        />
      )}
      {review && (
        <section className="stock-panel stock-stack" aria-labelledby="review-h">
          <h2 id="review-h">A quick look at the big differences</h2>
          <p className="stock-muted">Everything is saved. These counts are a long way from what was expected (the last count plus deliveries since).</p>
          <ul className="stock-history">
            {review.map((d) => (
              <li key={d.itemId}>
                <strong>{d.name}</strong>: expected {d.expected}, counted {d.counted} {d.baseUnit}s.{" "}
                {d.counted > d.expected ? "Did a delivery arrive that isn't logged?" : "Used faster than usual, or some went elsewhere?"}{" "}
                <DashLink href={`/dashboard/stock/${d.itemId}`}>Open</DashLink>
              </li>
            ))}
          </ul>
          <div className="stock-actions">
            <button type="button" className="stock-btn stock-btn-primary" onClick={() => (setDone(review.length), setReview(null))}>
              Looks right
            </button>
            <button type="button" className="stock-btn" onClick={() => start(review.map((d) => byId.get(d.itemId)).filter((i): i is ItemView => !!i))}>
              Count these again
            </button>
          </div>
        </section>
      )}
      {done !== null && (
        <section className="stock-empty" aria-live="polite">
          <CheckMark />
          <p>All counted. Thanks, {name.split(" ")[0]}.</p>
          <DashLink className="stock-btn" href="/dashboard/stock">
            Back to the shop
          </DashLink>
        </section>
      )}
    </StockPage>
  );
}

function Counting({ run, items, onMove, onPause, onFinish }: { run: Resume; items: ItemView[]; onMove: (i: number) => void; onPause: () => void; onFinish: () => void }) {
  const toast = useToast();
  const i = Math.min(run.index, items.length - 1);
  const item = items[i];
  const [mode, setMode] = useState<"packs" | "units">("units");
  const [n, setN] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setMode("units");
    setN("");
    input.current?.focus({ preventScroll: true });
  }, [item?.id]);
  if (!item) return null;
  const unitWord = (k: number) => (mode === "packs" ? (k === 1 ? "box" : "boxes") : `${item.baseUnit}${k === 1 ? "" : "s"}`);
  const value = n === "" ? null : Number(n);
  const step = (d: number) => setN(String(Math.max(0, (value ?? 0) + d)));
  const last = item.lastCount;
  const sameAsLast = () => {
    if (!last) return;
    setMode("units");
    setN(String(last.qty));
  };
  const next = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (value === null || !Number.isInteger(value) || value < 0) return toast({ message: "Type how many there are (0 if none)." });
    setBusy(true);
    try {
      await post("/api/staff/stock/count", { action: "save", sessionId: run.sessionId, itemId: item.id, qty: toBase(value, mode, item.packUnits) });
      if (i + 1 >= items.length) onFinish();
      else onMove(i + 1);
    } catch (err: any) {
      toast({ message: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stock-count stock" onSubmit={next} aria-label="Count stock">
      <div>
        <div className="stock-count-head">
          <p>
            {i + 1} of {items.length}
          </p>
          {i > 0 && (
            <button type="button" className="stock-btn" onClick={() => onMove(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className="stock-btn" onClick={onPause}>
            Pause
          </button>
        </div>
        <div className="stock-progress" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={i} aria-label="Items counted">
          <span style={{ width: `${(i / items.length) * 100}%` }} />
        </div>
      </div>
      <div className="stock-count-body">
        <Photo item={item} />
        <h2>{item.name}</h2>
        <p className="stock-muted">{last ? `Last count: ${last.qty} ${item.baseUnit}${last.qty === 1 ? "" : "s"}` : "Not counted before"}</p>
        {item.packUnits > 1 && (
          <div className="stock-toggle" role="group" aria-label={`Count in boxes or ${item.baseUnit}s. 1 box is ${item.packUnits}.`}>
            <button type="button" aria-pressed={mode === "packs"} onClick={() => (setMode("packs"), setN(""))}>
              Boxes
            </button>
            <button type="button" aria-pressed={mode === "units"} onClick={() => (setMode("units"), setN(""))}>
              {item.baseUnit[0].toUpperCase() + item.baseUnit.slice(1)}s
            </button>
          </div>
        )}
        {item.packUnits > 1 && <p className="stock-muted">1 box = {item.packUnits}</p>}
        <label>
          <span className="visually-hidden">How many {unitWord(2)}</span>
          <input ref={input} className="stock-count-number" type="number" inputMode="numeric" min={0} step={1} placeholder="0" value={n} onChange={(e) => setN(e.target.value)} />
        </label>
        <p className="stock-muted" aria-hidden="true">
          {unitWord(value ?? 2)}
        </p>
        <div className="stock-steppers">
          <button type="button" className="stock-btn" aria-label="One fewer" onClick={() => step(-1)}>
            −
          </button>
          <button type="button" className="stock-btn" aria-label="One more" onClick={() => step(1)}>
            +
          </button>
        </div>
        {last && (
          <button type="button" className="stock-btn" onClick={sameAsLast}>
            Same as last time ({last.qty})
          </button>
        )}
      </div>
      <div className="stock-count-foot">
        <button type="submit" className="stock-btn stock-btn-primary stock-btn-big" disabled={busy}>
          {i + 1 >= items.length ? "Save and finish" : "Next item →"}
        </button>
      </div>
    </form>
  );
}
