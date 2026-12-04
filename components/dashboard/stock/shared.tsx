"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/staff";
import { DashLink } from "@/components/dashboard/hq";
import { bare } from "@/core/nav";
import { CHIPS, ago, stockRole, type ChipKey, type LeftHint, type StockRole } from "@/core/stock";
import type { Permission } from "@/core/roles";
import type { ItemView, Supplier } from "@/demo/server/stock";

/** Demo: where the stock pictures come from (they are drawn for the demo, never a supplier's photos). */
export const PHOTO_CREDITS_URL = "https://github.com/cianmccaul/clinic-platform-demo/blob/main/CREDITS.md#stock-shop-pictures";

/** The stock shop's shared pieces (docs/stock-shop-report.md §2): page frame, phone tab bar, chips, photo, undo toast. */

export type { ItemView };

export async function post<T = any>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "That didn't work. Try again in a minute.");
  return j as T;
}

/** The catalogue as this person may see it (prices removed on the server unless you're an owner). */
export function useStock() {
  const [data, setData] = useState<{ role: StockRole; items: ItemView[]; suppliers?: Supplier[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/stock", { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't load the stock shop.");
      setData(j);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload };
}

export const roleOf = (permissions: readonly Permission[]) => stockRole(permissions) ?? "therapist";

const TABS: { href: string; label: string; min: StockRole }[] = [
  { href: "/dashboard/stock", label: "Shop", min: "therapist" },
  { href: "/dashboard/stock/due", label: "Due soon", min: "therapist" },
  { href: "/dashboard/stock/count", label: "Count", min: "reception" },
  { href: "/dashboard/stock/basket", label: "Basket", min: "owner" },
];
const RANK: Record<StockRole, number> = { therapist: 0, reception: 1, owner: 2 };

/** Every stock page: the HQ page frame, the shop's colours, the undo toast, and on phones a bottom tab bar. */
export function StockPage({ title, role, actions, children }: { title: string; role: StockRole; actions?: ReactNode; children: ReactNode }) {
  const pathname = bare(usePathname() ?? "");
  const tabs = TABS.filter((t) => RANK[role] >= RANK[t.min]);
  return (
    <DashboardShell bare title={title} actions={actions}>
      <ToastHost>
        <div className="stock stock-stack">{children}</div>
        <nav className="stock-tabbar stock" aria-label="Stock shop">
          {tabs.map((t) => (
            <DashLink key={t.href} href={t.href} aria-current={pathname === bare(t.href) ? "page" : undefined}>
              {t.label}
            </DashLink>
          ))}
        </nav>
      </ToastHost>
    </DashboardShell>
  );
}

// ---------------------------------------------------------------- chips

const SHAPES: Record<string, ReactNode> = {
  "circle-check": (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M4.8 8.2l2 2 4.4-4.6" style={{ stroke: "var(--stock-surface)" }} strokeWidth="1.8" fill="none" />
    </>
  ),
  triangle: <path d="M8 1.8L15 14H1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
  diamond: (
    <>
      <path d="M8 .8L15.2 8 8 15.2.8 8z" fill="currentColor" />
      <path d="M8 4.5v4.2M8 10.8v.6" style={{ stroke: "var(--stock-surface)" }} strokeWidth="1.8" />
    </>
  ),
  "dashed-circle": <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.6 2" />,
  "box-arrow": (
    <>
      <rect x="1" y="3" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.5 8h6M8.5 5.5L11 8l-2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </>
  ),
};

/** A status chip: its own shape and word, never colour alone (WCAG 1.4.1). */
export function Chip({ kind, extra }: { kind: ChipKey; extra?: string }) {
  const c = CHIPS[kind];
  return (
    <span className={`stock-chip stock-chip-${kind}`}>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        {SHAPES[c.shape]}
      </svg>
      {c.word}
      {extra ? ` · ${extra}` : ""}
    </span>
  );
}

/** The flag (if any) or the plain counted line. Until Forecast v2 (phase 4) this is all an item says: no forecast is faked. */
export function StatusLine({ item, now }: { item: ItemView; now: Date }) {
  const f = item.flag;
  return (
    <>
      {f ? <Chip kind={f.kind === "out_tap" ? "out" : "low"} /> : !item.lastCount ? <Chip kind="unknown" /> : null}
      {f && (
        <p className="stock-line">
          Flagged by {f.byYou ? "you" : f.by}
          {f.more ? ` (+${f.more})` : ""}, {ago(new Date(f.at), now)}
          {f.left ? ` · about ${f.left === "few" ? "a few" : f.left} left` : ""}
        </p>
      )}
      <p className="stock-line">{item.lastCount ? `Last counted ${countAgo(item.lastCount.at, now)} by ${item.lastCount.by}` : "Not counted yet"}</p>
    </>
  );
}
const countAgo = (at: string, now: Date) => {
  const days = Math.floor((now.getTime() - new Date(at).getTime()) / 86400e3);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

/**
 * The photo on a solid white tile, or a quiet placeholder. Production serves it only behind the staff login
 * (/api/staff/stock/<id>/image); the demo's are plain drawings in public/stock.
 */
export function Photo({ item }: { item: Pick<ItemView, "id" | "hasImage" | "name" | "imageUrl"> }) {
  return (
    <div className="stock-photo">
      {item.hasImage && item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" loading="lazy" width={120} height={120} />
      ) : (
        <span>No photo</span>
      )}
    </div>
  );
}

export const packLine = (i: Pick<ItemView, "packLabel" | "packUnits" | "baseUnit">) => i.packLabel || (i.packUnits > 1 ? `Pack of ${i.packUnits} ${i.baseUnit}s` : `Single ${i.baseUnit}`);
export const euro = (c: number) => `€${(c / 100).toFixed(2)}`;
export const VAT_WORD = { inc: "inc VAT", ex: "ex VAT", unknown: "VAT not known" } as const;

// ---------------------------------------------------------------- undo toast

type Toast = { message: string; undoEventId?: string; leftFor?: string; onChange?: () => void };
const ToastContext = createContext<(t: Toast | null) => void>(() => {});
export const useToast = () => useContext(ToastContext);

/**
 * Undo in place of "Are you sure?": the toast stays until the next action or 8 seconds, with a
 * close button. Solid, never glass.
 */
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((t: Toast | null) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(t);
    if (t) timer.current = setTimeout(() => setToast(null), 8000);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const act = async (fn: () => Promise<unknown>, after: string | null) => {
    if (!toast) return;
    setBusy(true);
    try {
      await fn();
      toast.onChange?.();
      show(after ? { message: after } : null);
    } catch (e: any) {
      show({ message: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="stock-toast stock" role="status" aria-live="polite">
          <p>{toast.message}</p>
          {toast.leftFor && (
            <span className="stock-toast-left" aria-label="About how many left?">
              {(["0", "1", "few"] as LeftHint[]).map((l) => (
                <button key={l} type="button" disabled={busy} onClick={() => act(() => post("/api/staff/stock/flag", { eventId: toast.leftFor, left: l }), "Thanks, noted.")}>
                  {l === "few" ? "A few" : l}
                </button>
              ))}
            </span>
          )}
          {toast.undoEventId && (
            <button type="button" disabled={busy} onClick={() => act(() => post("/api/staff/stock/undo", { eventId: toast.undoEventId }), "Undone.")}>
              Undo
            </button>
          )}
          <button type="button" aria-label="Close" onClick={() => show(null)}>
            ✕
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

/** Running low / We're out: one tap. The toast then offers "about how many left: 0 / 1 / a few" and Undo. */
export function FlagButtons({ item, onChange, big }: { item: ItemView; onChange: () => void; big?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const tap = async (kind: "low_tap" | "out_tap") => {
    setBusy(true);
    toast(null);
    try {
      const r = await post<{ id: string; foldsInto: string | null }>("/api/staff/stock/flag", { itemId: item.id, kind });
      onChange();
      const word = kind === "out_tap" ? "We're out" : "Running low";
      toast({
        message: r.foldsInto ? `${item.name}: already flagged, so your tap was added to it.` : `${word}: ${item.name}. About how many left?`,
        undoEventId: r.id,
        leftFor: r.foldsInto ? undefined : r.id,
        onChange,
      });
    } catch (e: any) {
      toast({ message: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stock-actions">
      <button type="button" className={`stock-btn stock-btn-low${big ? " stock-btn-big" : ""}`} disabled={busy} onClick={() => tap("low_tap")}>
        Running low
      </button>
      <button type="button" className={`stock-btn stock-btn-out${big ? " stock-btn-big" : ""}`} disabled={busy} onClick={() => tap("out_tap")}>
        We&apos;re out
      </button>
    </div>
  );
}

/** A check that draws in: calm, brief, and still under Reduce Motion. */
export function CheckMark({ size = 56 }: { size?: number }) {
  return (
    <svg className="stock-check-draw" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="var(--stock-ok-bg)" />
      <path d="M7 12.5l3.2 3.2L17.5 8.5" fill="none" stroke="var(--stock-ok-text)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const useNow = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
};
