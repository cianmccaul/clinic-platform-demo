"use client";

import { useState } from "react";
import { Notice } from "@/components/Brand";
import { PictureDrop, post, euro, uploadPicture, useToast } from "./shared";
import type { Draft, VatBasis } from "@/core/stock";
import type { Supplier } from "@/demo/server/stock";
// Demo: the sample supplier pages (demo/server/stock-pages.ts). Nothing is fetched from the internet.
import { SAMPLE_LINKS } from "@/demo/server/stock-pages";

type Imported = { draft: Draft; supplier: { name: string; hostname: string } | null; preview: string | null; tried: string[]; simulated?: boolean };

const SOURCE: Record<Draft["source"], string> = {
  "shopify-js": "the shop's product data",
  "shopify-json": "the shop's product data",
  "json-ld": "the page's product details",
  "open-graph": "the page's sharing tags (check the picture)",
  manual: "nothing: type it in",
};

/**
 * Paste a link (owners, report §5): the server reads the page once and fills a draft, which is checked here before
 * anything is saved. The pack size always needs a tick; a price's VAT basis is chosen, never assumed.
 */
export function AddItem({ suppliers, onClose, onAdded }: { suppliers: Supplier[]; onClose: () => void; onAdded: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [got, setGot] = useState<Imported | null>(null);

  const read = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setGot(await post<Imported>("/api/staff/stock/import", { url }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="stock-panel" aria-labelledby="add-item">
      <h2 id="add-item">Add an item</h2>
      {!got ? (
        <form className="stock-form" onSubmit={read}>
          <label>
            Supplier link
            <input type="url" inputMode="url" required placeholder="https://clinicsupplies.example/products/…" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus />
          </label>
          <p className="stock-muted">
            The Hub reads that one page for the name, price, pack size and a small picture. Known suppliers: {suppliers.filter((s) => s.platform !== "amazon").map((s) => s.hostname).join(", ") || "none yet"}. Amazon links
            are link-only.
          </p>
          <div className="stock-check stock-demo-note">
            <p>
              <strong>Simulated in the demo.</strong> Nothing is fetched from the internet: the demo has made-up supplier pages, read by the real importer. Try one:
            </p>
            <ul>
              {SAMPLE_LINKS.map((l) => (
                <li key={l}>
                  <button type="button" className="stock-link" onClick={() => setUrl(l)}>
                    {l.replace("https://", "")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {error && (
            <Notice tone="error">
              <p>{error}</p>
            </Notice>
          )}
          <div className="stock-actions">
            <button type="submit" className="stock-btn stock-btn-primary" disabled={busy}>
              {busy ? "Reading the page…" : "Read the page"}
            </button>
            <button type="button" className="stock-btn" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <Confirm got={got} onBack={() => setGot(null)} onClose={onClose} onAdded={onAdded} />
      )}
    </section>
  );
}

function Confirm({ got, onBack, onClose, onAdded }: { got: Imported; onBack: () => void; onClose: () => void; onAdded: () => void }) {
  const d = got.draft;
  const [name, setName] = useState(d.name);
  const [category, setCategory] = useState("");
  const [packUnits, setPackUnits] = useState(String(d.packUnits));
  const [baseUnit, setBaseUnit] = useState("unit");
  const [packLabel, setPackLabel] = useState(d.packMatch ? d.packMatch.replace(/^./, (c) => c.toUpperCase()) : "");
  const [packChecked, setPackChecked] = useState(false);
  const [price, setPrice] = useState(d.priceCents != null ? (d.priceCents / 100).toFixed(2) : "");
  const [vatBasis, setVatBasis] = useState<VatBasis>(d.vatBasis);
  const [vatRate, setVatRate] = useState("");
  const [keepImage, setKeepImage] = useState(!!got.preview);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const units = Number(packUnits);
    const cents = price.trim() ? Math.round(Number(price.replace(",", ".")) * 100) : null;
    if (!Number.isInteger(units) || units < 1) return setError("How many base units are in one pack? A whole number, 1 or more.");
    if (cents !== null && (!Number.isFinite(cents) || cents < 0)) return setError("The price should look like 14.50.");
    if (!packChecked) return setError("Tick to confirm the pack size first.");
    setBusy(true);
    try {
      const r = await post<{ id: string; imageNote: string | null }>("/api/staff/stock", {
        name,
        category: category || undefined,
        productUrl: d.productUrl,
        variantId: d.variantId,
        sku: d.sku,
        baseUnit,
        packLabel,
        packUnits: units,
        packChecked: true,
        priceCents: cents,
        vatBasis,
        vatRate: vatRate.trim() ? Number(vatRate) : null,
        imageUrl: keepImage ? d.imageUrl : null,
        imported: d.source !== "manual",
      });
      // The item is saved first; a picture that then fails to upload is said in the toast, and can be added from the item's page.
      const uploadNote = file ? await uploadPicture(r.id, file).then(() => null, (e: Error) => `The picture wasn't added: ${e.message}`) : null;
      onAdded();
      onClose();
      const note = uploadNote ?? r.imageNote;
      toast({ message: note ? `${name} added. ${note}` : `${name} added to the shop.` });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stock-form" onSubmit={save}>
      <p className="stock-muted">
        {got.supplier ? `Supplier: ${got.supplier.name} (${got.supplier.hostname})` : `New supplier: ${d.hostname}`}. Filled from {SOURCE[d.source]}.
        {got.simulated ? " (A made-up page: simulated in the demo.)" : ""}
      </p>
      {d.note && <p className="stock-check">{d.note}</p>}
      {got.preview && (
        <label style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={got.preview} alt="" width={72} height={72} style={{ objectFit: "contain", background: "var(--stock-photo-bg, #f4f2ee)", borderRadius: 8 }} />
          <span>
            <input type="checkbox" checked={keepImage} onChange={(e) => setKeepImage(e.target.checked)} /> Keep this picture (© {got.supplier?.name ?? d.hostname}, via link)
          </span>
        </label>
      )}
      {!got.preview && (
        <div>
          {d.linkOnly && <p className="stock-muted">Amazon pictures aren&apos;t copied. You can upload your own.</p>}
          {file ? (
            <p className="stock-muted">
              Picture: {file.name}.{" "}
              <button type="button" className="stock-btn" onClick={() => setFile(null)}>
                Remove
              </button>
            </p>
          ) : (
            <PictureDrop busy={busy} onFile={setFile} />
          )}
        </div>
      )}
      <label>
        Name
        <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="stock-row">
        <label>
          Category
          <input list="stock-cats" placeholder="Couch & linen" maxLength={60} value={category} onChange={(e) => setCategory(e.target.value)} />
        </label>
        <label>
          Base unit
          <input placeholder="roll, glove, tub" maxLength={30} value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)} />
        </label>
      </div>
      <datalist id="stock-cats">
        {["Couch & linen", "Tape", "Gels & lotions", "Wipes", "PPE", "Other"].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <div className="stock-row">
        <label>
          {baseUnit || "Unit"}s in one pack
          <input type="number" inputMode="numeric" min={1} step={1} required value={packUnits} onChange={(e) => (setPackUnits(e.target.value), setPackChecked(false))} />
        </label>
        <label>
          Pack, in words
          <input placeholder="Box of 6 rolls" maxLength={80} value={packLabel} onChange={(e) => setPackLabel(e.target.value)} />
        </label>
      </div>
      <p className={d.packFound ? "stock-muted" : "stock-check"}>
        {d.packFound ? `Read from "${d.packMatch}".` : "Please check: no pack size was found, so it says 1."} Sizes like 5cm or 250ml are never read as a count.
      </p>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <input type="checkbox" checked={packChecked} onChange={(e) => setPackChecked(e.target.checked)} required /> The pack size is right
      </label>
      <div className="stock-row">
        <label>
          Price per pack (€)
          <input inputMode="decimal" placeholder={d.linkOnly ? "Type the price" : "14.50"} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          VAT basis
          <select value={vatBasis} onChange={(e) => setVatBasis(e.target.value as VatBasis)}>
            <option value="inc">Includes VAT</option>
            <option value="ex">Excludes VAT</option>
            <option value="unknown">Not sure</option>
          </select>
        </label>
        <label>
          VAT rate (%)
          <input inputMode="decimal" placeholder="e.g. 23" value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
        </label>
      </div>
      {d.priceCents != null && <p className="stock-muted">The page said {euro(d.priceCents)}. Check whether that included VAT.</p>}
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      <div className="stock-actions">
        <button type="submit" className="stock-btn stock-btn-primary" disabled={busy}>
          {busy ? "Adding…" : "Add to the shop"}
        </button>
        <button type="button" className="stock-btn" onClick={onBack}>
          Another link
        </button>
        <button type="button" className="stock-btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
