"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Notice } from "@/components/Brand";
import { DashLink } from "@/components/dashboard/hq";
import { AddItem } from "./AddItem";
import { Chip, FlagButtons, PHOTO_CREDITS_URL, Photo, StatusLine, StockPage, VAT_WORD, euro, packLine, post, useNow, useStock, useToast, type ItemView } from "./shared";
import type { StockRole } from "@/core/stock";

type Status = "all" | "low" | "out" | "unknown";
const STATUS: { key: Status; label: string }[] = [
  { key: "all", label: "All" },
  { key: "low", label: "Running low" },
  { key: "out", label: "We're out" },
  { key: "unknown", label: "Not counted yet" },
];
const matches = (i: ItemView, s: Status) =>
  s === "all" || (s === "low" && i.flag?.kind === "low_tap") || (s === "out" && i.flag?.kind === "out_tap") || (s === "unknown" && !i.lastCount);

/** Clinic › Stock shop › Shop: search, category chips, status chips, and a card per item. */
export function Shop({ role }: { role: StockRole }) {
  const { data, error, reload } = useStock();
  const now = useNow();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [status, setStatus] = useState<Status>("all");
  const [adding, setAdding] = useState(false);
  const items = data?.items ?? [];
  const cats = useMemo(() => ["All", ...[...new Set(items.map((i) => i.category))].sort()], [items]);
  const shown = items.filter((i) => (cat === "All" || i.category === cat) && matches(i, status) && `${i.name} ${i.category}`.toLowerCase().includes(q.trim().toLowerCase()));

  const actions = (
    <>
      {role !== "therapist" && (
        <DashLink className="hq-btn hq-btn-sm" href="/dashboard/stock/count">
          Start count
        </DashLink>
      )}
      {role === "owner" && (
        <>
          <DashLink className="hq-btn hq-btn-sm" href="/dashboard/stock/labels">
            Shelf labels
          </DashLink>
          <button type="button" className="hq-btn hq-btn-sm" onClick={() => setAdding(true)}>
            Paste link
          </button>
        </>
      )}
    </>
  );

  return (
    <StockPage title="Stock shop" role={role} actions={actions}>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      {role === "owner" && <DeletedToast onChange={reload} />}
      {role === "owner" && adding && <AddItem suppliers={data?.suppliers ?? []} onClose={() => setAdding(false)} onAdded={reload} />}
      {!data && !error && <p className="stock-muted">Loading…</p>}
      {data && items.length === 0 && !adding && (
        <div className="stock-empty">
          <svg width="96" height="64" viewBox="0 0 96 64" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" className="stock-muted">
            <path d="M6 22h84M6 50h84M12 22v34M84 22v34M22 22V10h14v12M44 22V6h12v16M62 50V36h16v14" />
          </svg>
          {role === "owner" ? (
            <>
              <p>No stock items yet. Paste a supplier link to add your first one.</p>
              <button type="button" className="stock-btn stock-btn-primary" onClick={() => setAdding(true)}>
                Paste link
              </button>
            </>
          ) : (
            <p>No stock items yet. An owner adds them from a supplier link.</p>
          )}
        </div>
      )}
      {items.length > 0 && (
        <>
          <div className="stock-toolbar">
            <input className="stock-search" type="search" placeholder="Search stock" aria-label="Search stock" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="stock-chips" role="group" aria-label="Category">
              {cats.map((c) => (
                <button key={c} type="button" className="stock-chip-btn" aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="stock-chips" role="group" aria-label="Status">
              {STATUS.map((s) => (
                <button key={s.key} type="button" className="stock-chip-btn" aria-pressed={status === s.key} onClick={() => setStatus(s.key)}>
                  {s.key === "all" ? "All" : <Chip kind={s.key} extra={String(items.filter((i) => matches(i, s.key)).length)} />}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="stock-muted">Nothing matches. Try another search or chip.</p>
          ) : (
            <div className="stock-grid">
              {shown.map((i) => (
                <Card key={i.id} item={i} role={role} now={now} onChange={reload} />
              ))}
            </div>
          )}
          <p className="stock-muted stock-credits">
            Pictures drawn for this demo. <a href={PHOTO_CREDITS_URL}>Photo credits</a>
          </p>
        </>
      )}
    </StockPage>
  );
}

function Card({ item, role, now, onChange }: { item: ItemView; role: StockRole; now: Date; onChange: () => void }) {
  const unit = item.priceCents != null && item.packUnits > 1 ? ` · ${euro(Math.round(item.priceCents / item.packUnits))}/${item.baseUnit}` : "";
  const label = `${item.name}, ${item.flag ? (item.flag.kind === "out_tap" ? "we're out" : "running low") : item.lastCount ? "counted" : "not counted yet"}`;
  return (
    <article className="stock-card" aria-label={label}>
      <Photo item={item} />
      <div className="stock-card-body">
        <h2>
          <DashLink href={`/dashboard/stock/${item.id}`}>{item.name}</DashLink>
        </h2>
        <p className="stock-line">{packLine(item)}</p>
        {item.priceCents != null && (
          <p className="stock-price">
            {euro(item.priceCents)} {item.vatBasis ? VAT_WORD[item.vatBasis] : ""}
            <span className="stock-muted">{unit}</span>
          </p>
        )}
        <StatusLine item={item} now={now} />
        <FlagButtons item={item} onChange={onChange} />
        {role !== "therapist" && (
          <DashLink className="stock-btn" href={`/dashboard/stock/${item.id}#delivery`}>
            Log delivery
          </DashLink>
        )}
      </div>
    </article>
  );
}

/** Just after Delete on an item's page: "[name] deleted · Undo" for about 10 seconds. Undo is Restore. */
function DeletedToast({ onChange }: { onChange: () => void }): ReactNode {
  const toast = useToast();
  useEffect(() => {
    const raw = sessionStorage.getItem("stock:deleted");
    if (!raw) return;
    sessionStorage.removeItem("stock:deleted");
    const { id, name } = JSON.parse(raw) as { id: string; name: string };
    toast({ message: `${name} deleted`, onUndo: () => post(`/api/staff/stock/${id}/restore`), onChange, ms: 10_000 });
  }, [toast, onChange]);
  return null;
}
