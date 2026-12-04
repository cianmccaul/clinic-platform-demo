"use client";

import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/Brand";
import { DashLink } from "@/components/dashboard/hq";
import { FlagButtons, PHOTO_CREDITS_URL, Photo, StatusLine, StockPage, VAT_WORD, euro, packLine, post, useNow, useToast, type ItemView } from "./shared";
import { toBase, type StockRole, type VatBasis } from "@/core/stock";

const KIND: Record<string, string> = { count: "Counted", delivery: "Delivery", low_tap: "Running low", out_tap: "We're out", adjustment: "Correction" };

/**
 * One item, and the page a shelf QR code opens: on a phone, Running low / We're out are the first
 * thing under the name, big. Reception and owners also log deliveries here; owners change its details and picture.
 */
export function Item({ id, role }: { id: string; role: StockRole }) {
  const [item, setItem] = useState<ItemView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/staff/stock/${encodeURIComponent(id)}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't load this item.");
      setItem(j.item);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <StockPage title={item?.name ?? "Stock item"} role={role}>
      <p>
        <DashLink href="/dashboard/stock">← Stock shop</DashLink>
      </p>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      {!item && !error && <p className="stock-muted">Loading…</p>}
      {item && (
        <>
          <article className="stock-card" aria-label={item.name}>
            <Photo item={item} />
            <div className="stock-card-body">
              <h2>{item.name}</h2>
              <p className="stock-line">{packLine(item)}</p>
              {item.imageCredit && (
                <p className="stock-line">
                  Image {item.imageCredit} · <a href={PHOTO_CREDITS_URL}>Photo credits</a>
                </p>
              )}
              {item.priceCents != null && (
                <p className="stock-price">
                  {euro(item.priceCents)} {item.vatBasis ? VAT_WORD[item.vatBasis] : ""}
                  {item.vatRate != null ? ` · VAT ${item.vatRate}%` : ""}
                </p>
              )}
              <StatusLine item={item} now={now} />
            </div>
          </article>
          <FlagButtons item={item} onChange={load} big />
          {role !== "therapist" && <Delivery item={item} onChange={load} />}
          {role === "owner" && <Settings item={item} onChange={load} />}
          <section className="stock-panel" aria-labelledby="history">
            <h2 id="history">History</h2>
            {item.history.length === 0 ? (
              <p className="stock-muted">Nothing yet.</p>
            ) : (
              <ul className="stock-history">
                {item.history.map((h) => (
                  <li key={h.id} className={h.undone ? "is-undone" : undefined}>
                    {new Date(h.at).toLocaleDateString("en-IE", { timeZone: "Europe/Dublin", day: "numeric", month: "short" })} · {KIND[h.kind] ?? h.kind}
                    {h.qty != null ? ` · ${h.kind === "delivery" ? "+" : ""}${h.qty} ${item.baseUnit}${h.qty === 1 ? "" : "s"}` : ""}
                    {h.part ? " (part)" : ""} · {h.folded ? "added by" : "by"} {h.by}
                    {h.undone ? " · undone" : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </StockPage>
  );
}

/** Log a delivery, all of it or part: in boxes or units, saved in base units. */
function Delivery({ item, onChange }: { item: ItemView; onChange: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"packs" | "units">(item.packUnits > 1 ? "packs" : "units");
  const [n, setN] = useState("");
  const [part, setPart] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = toBase(Number(n), mode, item.packUnits);
    if (!Number.isInteger(qty) || qty <= 0) return toast({ message: "How many arrived? A whole number above 0." });
    setBusy(true);
    try {
      const r = await post<{ id: string }>("/api/staff/stock/delivery", { itemId: item.id, qty, part });
      setN("");
      setPart(false);
      onChange();
      toast({ message: `Delivery logged: +${qty} ${item.baseUnit}${qty === 1 ? "" : "s"}${part ? " (part)" : ""}.`, undoEventId: r.id, onChange });
    } catch (err: any) {
      toast({ message: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="stock-panel" id="delivery" aria-labelledby="delivery-h">
      <h2 id="delivery-h">Log a delivery</h2>
      <form className="stock-form" onSubmit={save}>
        {item.packUnits > 1 && (
          <div className="stock-toggle" role="group" aria-label="Count in">
            <button type="button" aria-pressed={mode === "packs"} onClick={() => setMode("packs")}>
              Boxes
            </button>
            <button type="button" aria-pressed={mode === "units"} onClick={() => setMode("units")}>
              {item.baseUnit[0].toUpperCase() + item.baseUnit.slice(1)}s
            </button>
          </div>
        )}
        <div className="stock-row">
          <label>
            How many arrived ({mode === "packs" ? `boxes of ${item.packUnits}` : `${item.baseUnit}s`})
            <input type="number" inputMode="numeric" min={1} step={1} required value={n} onChange={(e) => setN(e.target.value)} />
          </label>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={part} onChange={(e) => setPart(e.target.checked)} /> Part of the order (more to come)
        </label>
        <div className="stock-actions">
          <button type="submit" className="stock-btn stock-btn-primary" disabled={busy}>
            Log delivery
          </button>
        </div>
      </form>
    </section>
  );
}

/** Owners: the item's details and picture (Replace from a link, or Remove). Every change is in the audit log. */
function Settings({ item, onChange }: { item: ItemView; onChange: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: item.name,
    category: item.category,
    baseUnit: item.baseUnit,
    packLabel: item.packLabel,
    packUnits: String(item.packUnits),
    price: item.priceCents != null ? (item.priceCents / 100).toFixed(2) : "",
    vatBasis: item.vatBasis ?? "unknown",
    vatRate: item.vatRate != null ? String(item.vatRate) : "",
  });
  const [imageUrl, setImageUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      onChange();
      toast({ message: done });
    } catch (err: any) {
      toast({ message: err.message });
    } finally {
      setBusy(false);
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () =>
        post(
          `/api/staff/stock/${item.id}`,
          {
            name: f.name,
            category: f.category,
            baseUnit: f.baseUnit,
            packLabel: f.packLabel,
            packUnits: Number(f.packUnits),
            packChecked: true,
            priceCents: f.price.trim() ? Math.round(Number(f.price.replace(",", ".")) * 100) : null,
            vatBasis: f.vatBasis as VatBasis,
            vatRate: f.vatRate.trim() ? Number(f.vatRate) : null,
          },
          "PATCH"
        ),
      "Saved."
    );
  };
  return (
    <section className="stock-panel" aria-labelledby="settings">
      <h2 id="settings">Details (owners)</h2>
      <form className="stock-form" onSubmit={save}>
        <label>
          Name
          <input required value={f.name} onChange={set("name")} />
        </label>
        <div className="stock-row">
          <label>
            Category
            <input required value={f.category} onChange={set("category")} />
          </label>
          <label>
            Base unit
            <input required value={f.baseUnit} onChange={set("baseUnit")} />
          </label>
          <label>
            Units in one pack
            <input type="number" min={1} step={1} required value={f.packUnits} onChange={set("packUnits")} />
          </label>
          <label>
            Pack, in words
            <input value={f.packLabel} onChange={set("packLabel")} />
          </label>
        </div>
        <div className="stock-row">
          <label>
            Price per pack (€)
            <input inputMode="decimal" value={f.price} onChange={set("price")} />
          </label>
          <label>
            VAT basis
            <select value={f.vatBasis} onChange={set("vatBasis")}>
              <option value="inc">Includes VAT</option>
              <option value="ex">Excludes VAT</option>
              <option value="unknown">Not sure</option>
            </select>
          </label>
          <label>
            VAT rate (%)
            <input inputMode="decimal" value={f.vatRate} onChange={set("vatRate")} />
          </label>
        </div>
        {item.productUrl && (
          <p className="stock-muted">
            Supplier page:{" "}
            <a href={item.productUrl} target="_blank" rel="noopener noreferrer">
              {item.supplierName ?? new URL(item.productUrl).hostname}
            </a>
            {item.variantId ? ` · variant ${item.variantId}` : ""}
            {item.sku ? ` · SKU ${item.sku}` : ""}
          </p>
        )}
        <div className="stock-actions">
          <button type="submit" className="stock-btn stock-btn-primary" disabled={busy}>
            Save details
          </button>
        </div>
      </form>
      <h2 style={{ marginTop: 20 }}>Picture</h2>
      {item.linkOnly ? (
        <p className="stock-muted">Amazon items never store a picture.</p>
      ) : (
        <form className="stock-form" onSubmit={(e) => (e.preventDefault(), run(() => post(`/api/staff/stock/${item.id}/image`, { imageUrl }), "Picture replaced."))}>
          <p className="stock-muted">{item.hasImage ? `Image ${item.imageCredit ?? "© supplier, via link"}.` : "No picture."} One small copy is kept, seen only by staff.</p>
          <label>
            Replace with the picture at this link
            <input type="url" placeholder="https://clinicsupplies.example/cdn/box.svg" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} required />
          </label>
          <div className="stock-actions">
            <button type="submit" className="stock-btn" disabled={busy}>
              Replace
            </button>
            {item.hasImage && (
              <button type="button" className="stock-btn" disabled={busy} onClick={() => run(() => post(`/api/staff/stock/${item.id}/image`, undefined, "DELETE"), "Picture removed.")}>
                Remove
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
