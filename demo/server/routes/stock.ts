/**
 * The stock shop's routes (production's app/api/staff/stock/*), behind the stock-shop switch: 404 to anyone it isn't
 * visible to (demo/server/permissions.ts ROUTE_FEATURES). Prices and supplier links never leave here for anyone but owners.
 */
import { stockRole, type FlagKind, type LeftHint } from "@/core/stock";
import { can, PERMISSIONS } from "@/core/roles";
import { PERSONAS, currentRole } from "../../roles";
import { importLink } from "../stock-pages";
import { UPLOAD_MAX_BYTES, sniffImage, uploadCredit } from "@/core/stock";
import { addLeftHint, createItem, finishCount, flag, itemView, listItems, logDelivery, saveCount, setDeleted, setImage, setUploadedImage, startCount, suppliers, undo, updateItem, StockError } from "../stock";
import { isUpload } from "../upload";
import { audit, type Db } from "../db";
import { fail, ok, route, type Handler } from "../router";

const who = () => {
  const role = currentRole();
  const perms = PERMISSIONS.filter((p) => can(role, p));
  const p = PERSONAS[role];
  return { role: stockRole(perms) ?? "therapist", actor: { id: p.id, name: p.name, owner: role === "owner" } };
};
/** Production's stockFail: a StockError's own words and status. */
const safe = (h: Handler): Handler => (db, now, req) => {
  try {
    return h(db, now, req);
  } catch (err) {
    if (err instanceof StockError) return fail(err.status, { error: err.message });
    throw err;
  }
};
const LEFT: LeftHint[] = ["0", "1", "few"];
const noteAudit = (db: Db, now: number, action: string, note: string) => audit(db, now, { actor: "reception", by: `${who().actor.name}`, action, note });

route("GET", "/api/staff/stock", safe((db, now) => {
  const { role, actor } = who();
  return ok({ role, items: listItems(db, now, role, actor.id), ...(role === "owner" ? { suppliers: suppliers() } : {}) });
}));

route("POST", "/api/staff/stock", safe((db, now, req) => {
  const b = req.body ?? {};
  if (!String(b.name ?? "").trim()) return fail(400, { error: "Give it a name." });
  if (b.packChecked !== true) return fail(400, { error: "Check the pack size first." });
  const packUnits = Number(b.packUnits);
  if (!Number.isInteger(packUnits) || packUnits < 1 || packUnits > 10000) return fail(400, { error: "How many base units are in one pack? A whole number, 1 or more." });
  if (b.priceCents != null && (!Number.isInteger(b.priceCents) || b.priceCents < 0)) return fail(400, { error: "The price should look like 14.50." });
  const host = b.productUrl ? String(b.productUrl) : null;
  const r = createItem(db, now, {
    name: String(b.name), category: b.category, productUrl: host, variantId: b.variantId ?? null, sku: b.sku ?? null, baseUnit: b.baseUnit, packLabel: b.packLabel, packUnits,
    priceCents: b.priceCents ?? null, vatBasis: ["inc", "ex", "unknown"].includes(b.vatBasis) ? b.vatBasis : "unknown", vatRate: b.vatRate ?? null, imageUrl: b.imageUrl ?? null,
    linkOnly: !!host && /amazon\.|amzn\./.test(host),
  });
  noteAudit(db, now, "stock.item.created", String(b.name));
  return ok(r);
}));

route("GET", "/api/staff/stock/:id", safe((db, now, req) => {
  const { role, actor } = who();
  const item = itemView(db, now, req.params.id, role, actor.id);
  if (!item) return fail(404, { error: "That item isn't in the shop." });
  // A deleted item's page is for owners only; anyone else (a shelf QR code, say) is told it isn't in the shop any more.
  if (item.deleted && role !== "owner") return fail(410, { error: "This item isn't in the shop any more.", gone: true });
  return ok({ role, item });
}));

route("DELETE", "/api/staff/stock/:id", safe((db, now, req) => {
  const r = setDeleted(db, now, who().actor, req.params.id, true);
  noteAudit(db, now, "stock_item.deleted", r.name);
  return ok({ ok: true, ...r });
}));

route("POST", "/api/staff/stock/:id/restore", safe((db, now, req) => {
  const r = setDeleted(db, now, who().actor, req.params.id, false);
  noteAudit(db, now, "stock_item.restored", r.name);
  return ok({ ok: true, ...r });
}));

/** Upload a picture (owners): the file itself as the body. PNG, JPEG or WebP (by its first bytes) up to 5 MB. */
route("PUT", "/api/staff/stock/:id/image", safe((db, now, req) => {
  const u = req.body;
  if (!isUpload(u)) return fail(400, { error: "Choose a picture to upload." });
  if (u.size > UPLOAD_MAX_BYTES) return fail(413, { error: "That picture is over 5 MB. Choose a smaller one." });
  if (!sniffImage(Uint8Array.from(u.head))) return fail(415, { error: "That file isn't a PNG, JPEG or WebP picture." });
  if (!u.dataUrl) return fail(400, { error: "That picture couldn't be read. Try another." });
  const { actor } = who();
  setUploadedImage(db, now, req.params.id, u.dataUrl, uploadCredit(actor.name));
  noteAudit(db, now, "stock_item.picture_uploaded", req.params.id);
  return ok({ ok: true });
}));

route("PATCH", "/api/staff/stock/:id", safe((db, now, req) => {
  updateItem(db, now, req.params.id, req.body ?? {});
  noteAudit(db, now, "stock.item.changed", req.params.id);
  return ok({ ok: true });
}));

route("POST", "/api/staff/stock/:id/image", safe((db, now, req) => {
  setImage(db, now, req.params.id, String(req.body?.imageUrl ?? ""));
  return ok({ ok: true });
}));
route("DELETE", "/api/staff/stock/:id/image", safe((db, now, req) => {
  setImage(db, now, req.params.id, null);
  return ok({ ok: true });
}));

route("POST", "/api/staff/stock/flag", safe((db, now, req) => {
  const b = req.body ?? {};
  const { actor } = who();
  if (b.eventId) {
    if (!LEFT.includes(b.left)) return fail(400, { error: "0, 1 or a few?" });
    addLeftHint(db, now, actor, String(b.eventId), b.left);
    return ok({ ok: true });
  }
  if (b.kind !== "low_tap" && b.kind !== "out_tap") return fail(400, { error: "Running low or we're out?" });
  return ok(flag(db, now, actor, String(b.itemId ?? ""), { kind: b.kind as FlagKind, left: LEFT.includes(b.left) ? b.left : undefined }));
}));

route("POST", "/api/staff/stock/undo", safe((db, now, req) => {
  undo(db, now, who().actor, String(req.body?.eventId ?? ""));
  return ok({ ok: true });
}));

route("POST", "/api/staff/stock/delivery", safe((db, now, req) => {
  const r = logDelivery(db, now, who().actor, String(req.body?.itemId ?? ""), { qty: Number(req.body?.qty), part: !!req.body?.part });
  noteAudit(db, now, "stock.delivery", String(req.body?.itemId));
  return ok(r);
}));

route("POST", "/api/staff/stock/count", safe((db, now, req) => {
  const b = req.body ?? {};
  const { actor } = who();
  if (b.action === "start") {
    if (!Array.isArray(b.itemIds) || !b.itemIds.length) return fail(400, { error: "Choose what to count." });
    return ok(startCount(db, now, actor, b.itemIds.map(String)));
  }
  if (b.action === "save") return ok(saveCount(db, now, actor, String(b.sessionId), String(b.itemId), Number(b.qty)));
  if (b.action === "finish") return ok({ differences: finishCount(db, now, String(b.sessionId)) });
  return fail(400, { error: "Start, save or finish?" });
}));

route("POST", "/api/staff/stock/import", safe((_db, _now, req) => {
  const r = importLink(String(req.body?.url ?? ""));
  return "error" in r ? fail(400, { error: r.error }) : ok(r);
}));
