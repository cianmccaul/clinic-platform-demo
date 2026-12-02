"use client";

import { useEffect, useState } from "react";
import { renderSVG } from "uqr";
import { Notice } from "@/components/Brand";
import { DashLink, useDashHref } from "@/components/dashboard/hq";
import { Chip, StockPage, euro, packLine, useNow, useStock, type ItemView } from "./shared";
import { ago, type StockRole } from "@/core/stock";

const Row = ({ item, now }: { item: ItemView; now: Date }) => (
  <li>
    <DashLink href={`/dashboard/stock/${item.id}`}>{item.name}</DashLink> · {packLine(item)}
    {item.flag && (
      <span className="stock-muted">
        {" "}
        · flagged by {item.flag.byYou ? "you" : item.flag.by}
        {item.flag.more ? ` (+${item.flag.more})` : ""}, {ago(new Date(item.flag.at), now)}
      </span>
    )}
  </li>
);

/**
 * Due soon, before Forecast v2 exists: what staff have flagged, out first, then running low. Items
 * never counted sit in their own calm section, and nothing ever says "all stocked" when it can't know.
 */
export function DueSoon({ role }: { role: StockRole }) {
  const { data, error } = useStock();
  const now = useNow();
  const items = data?.items ?? [];
  const out = items.filter((i) => i.flag?.kind === "out_tap");
  const low = items.filter((i) => i.flag?.kind === "low_tap");
  const unknown = items.filter((i) => !i.lastCount && !i.flag);
  return (
    <StockPage title="Due soon" role={role}>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      {!data && !error && <p className="stock-muted">Loading…</p>}
      {data && (
        <>
          <p className="stock-muted">Forecasts come in a later update. For now this is what staff have flagged.</p>
          {[
            { kind: "out" as const, list: out, title: "We're out" },
            { kind: "low" as const, list: low, title: "Running low" },
          ].map(
            (s) =>
              s.list.length > 0 && (
                <section key={s.kind} className="stock-panel" aria-label={s.title}>
                  <h2>
                    <Chip kind={s.kind} extra={String(s.list.length)} />
                  </h2>
                  <ul className="stock-history">
                    {s.list.map((i) => (
                      <Row key={i.id} item={i} now={now} />
                    ))}
                  </ul>
                </section>
              )
          )}
          {out.length + low.length === 0 && (
            <p className="stock-panel">{unknown.length ? `Nothing flagged. We can't tell more yet: ${unknown.length} item${unknown.length === 1 ? " hasn't" : "s haven't"} been counted.` : "Nothing flagged by staff."}</p>
          )}
          {unknown.length > 0 && (
            <section className="stock-panel" aria-label="Not counted yet">
              <h2>
                <Chip kind="unknown" extra={String(unknown.length)} />
              </h2>
              <p className="stock-muted">{unknown.map((i) => i.name).join(", ")}</p>
              {role !== "therapist" && (
                <DashLink className="stock-btn" href="/dashboard/stock/count">
                  Quick count these →
                </DashLink>
              )}
            </section>
          )}
        </>
      )}
    </StockPage>
  );
}

/**
 * Basket (owners). Ordering from the Hub (pre-filled carts, purchase orders, approvals) comes in phases 5–6. For now:
 * the flagged items by supplier, with each supplier's free-delivery threshold and cut-off, to order as usual.
 */
export function Basket({ role }: { role: StockRole }) {
  const { data, error } = useStock();
  const flagged = (data?.items ?? []).filter((i) => i.flag);
  const bySupplier = new Map<string, ItemView[]>();
  for (const i of flagged) bySupplier.set(i.supplierName ?? "No supplier", [...(bySupplier.get(i.supplierName ?? "No supplier") ?? []), i]);
  const sup = (name: string) => data?.suppliers?.find((s) => s.name === name);
  return (
    <StockPage title="Basket" role={role}>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      {data && flagged.length === 0 && (
        <div className="stock-empty">
          <p>Your basket is empty. Items flagged running low or out will appear here.</p>
          <DashLink className="stock-btn" href="/dashboard/stock/due">
            Due soon
          </DashLink>
        </div>
      )}
      {data && flagged.length > 0 && (
        <>
          <p className="stock-muted">Ordering from the Hub comes in a later update. Order these as usual, then log the delivery when it arrives.</p>
          {[...bySupplier].map(([name, list]) => {
            const s = sup(name);
            return (
              <section key={name} className="stock-panel" aria-label={name}>
                <h2>{name}</h2>
                {s && (
                  <p className="stock-muted">
                    {s.freeThresholdCents != null ? `Free delivery over ${euro(s.freeThresholdCents)}` : "Delivery terms not known"}
                    {s.deliveryFeeCents != null ? `, else ${euro(s.deliveryFeeCents)}` : ""}
                    {s.cutoff ? ` · order before ${s.cutoff.replace(/^(\d+):00$/, (_, h) => `${Number(h) > 12 ? Number(h) - 12 : h}${Number(h) >= 12 ? "pm" : "am"}`)} for same-day dispatch` : ""}
                  </p>
                )}
                <ul className="stock-history">
                  {list.map((i) => (
                    <li key={i.id}>
                      <Chip kind={i.flag!.kind === "out_tap" ? "out" : "low"} /> {i.name} · {packLine(i)}
                      {i.priceCents != null ? ` · ${euro(i.priceCents)}` : ""}
                      {i.productUrl && (
                        <>
                          {" · "}
                          <a href={i.productUrl} target="_blank" rel="noopener noreferrer">
                            Supplier page
                          </a>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </StockPage>
  );
}

/** Shelf labels (owners): an A4 sheet, one QR code per item → the item's page. The code holds nothing but that link. */
export function Labels({ role }: { role: StockRole }) {
  const { data, error } = useStock();
  const href = useDashHref();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const items = data?.items ?? [];
  return (
    <StockPage
      title="Shelf labels"
      role={role}
      actions={
        <button type="button" className="hq-btn hq-btn-sm" onClick={() => window.print()}>
          Print
        </button>
      }>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
      <p className="stock-muted">
        A4 sheet of 21 labels (63.5 × 38.1 mm). Print at 100% (no scaling). Each code opens that item, where anyone can tap Running low. Laminate the ones for treatment rooms.
      </p>
      {origin && items.length > 0 && (
        <div className="stock-labels">
          {items.map((i) => (
            <div key={i.id} className="stock-label">
              <span dangerouslySetInnerHTML={{ __html: renderSVG(`${origin}${href(`/dashboard/stock/${i.id}`)}`, { border: 1, ecc: "M" }) }} />
              <div>
                <strong>{i.name}</strong>
                <span>{packLine(i)}</span>
                <span>Running low? Scan me</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </StockPage>
  );
}
