/**
 * The stock shop in the demo (production's lib/stock.ts, which keeps it in Postgres). The same rules: events are only
 * ever added (a flag, a delivery, a count), Undo is another event pointing at the one it undoes, a second tap within
 * 48 hours folds into the first, and prices and supplier links are removed here, before anything is answered, for
 * everyone but owners (withoutPrices).
 *
 * The catalogue is 30 made-up clinic supplies from three made-up suppliers, with studio-style rendered pictures (public/stock). A few are running
 * low, two are out, a couple of deliveries have come in part, and three have never been counted.
 */
import { bigDifference, foldTarget, withoutPrices, type FlagKind, type LeftHint, type StockRole, type VatBasis } from "@/core/stock";
import { SUPPLIERS, pictureFor } from "./stock-pages";

export type StockItem = {
  id: string;
  name: string;
  category: string;
  supplierHost: string | null;
  productUrl: string | null;
  variantId: string | null;
  sku: string | null;
  baseUnit: string;
  packLabel: string;
  packUnits: number;
  packChecked: boolean;
  priceCents: number | null;
  currency: string;
  vatBasis: VatBasis;
  vatRate: number | null;
  linkOnly: boolean;
  discontinued: boolean;
  /** The demo's drawing (public/stock), where production keeps a small thumbnail in the database. */
  image: string | null;
  imageSourceUrl: string | null;
  imageCredit: string | null;
  /** Delete is a soft delete (December 2026, as in production): set while deleted; Restore clears it. */
  deletedAt?: string | null;
  deletedByName?: string | null;
};
export type StockEvent = {
  id: string;
  seq: number;
  itemId: string;
  kind: "count" | "delivery" | "low_tap" | "out_tap" | "undo";
  qty: number | null;
  left: LeftHint | null;
  part: boolean;
  userId: string;
  userName: string;
  at: string;
  foldsInto: string | null;
  sessionId: string | null;
  undoes: string | null;
};
export type CountSession = { id: string; startedAt: string; finishedAt: string | null; itemIds: string[]; by: string };
export type StockStore = { items: StockItem[]; events: StockEvent[]; sessions: CountSession[]; seq: number };

export type Flag = { id: string; kind: FlagKind; by: string; at: string; left: LeftHint | null; more: number; byYou: boolean };
export type HistoryLine = { id: string; kind: string; qty: number | null; part: boolean; by: string; at: string; undone: boolean; folded: boolean };
export type ItemView = {
  id: string;
  name: string;
  category: string;
  packLabel: string;
  packUnits: number;
  baseUnit: string;
  supplierName: string | null;
  hasImage: boolean;
  /** Demo: the picture's address (production serves it from /api/staff/stock/<id>/image, behind the staff sign-in). */
  imageUrl: string | null;
  imageCredit: string | null;
  linkOnly: boolean;
  discontinued: boolean;
  /** Set only for a deleted item, which only owners are shown (everyone else gets "isn't in the shop any more"). */
  deleted?: { at: string; by: string } | null;
  lastCount: { qty: number; at: string; by: string } | null;
  deliveredSinceCount: number;
  flag: Flag | null;
  history: HistoryLine[];
  // Owners only (removed for everyone else by withoutPrices):
  priceCents?: number | null;
  currency?: string;
  vatBasis?: VatBasis;
  vatRate?: number | null;
  productUrl?: string | null;
  variantId?: string | null;
  sku?: string | null;
  imageSourceUrl?: string | null;
  packChecked?: boolean;
  supplierThresholdCents?: number | null;
  supplierFeeCents?: number | null;
};
export type Difference = { itemId: string; name: string; expected: number; counted: number; baseUnit: string };
export type Supplier = { id: string; name: string; hostname: string; platform: string; pricesBasis: VatBasis; freeThresholdCents: number | null; deliveryFeeCents: number | null; cutoff: string | null; note: string };
export type Actor = { id: string; name: string; owner?: boolean };

export class StockError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const suppliers = (): Supplier[] => SUPPLIERS.map((s) => ({ id: s.hostname, ...s }));
/**
 * Demo: every picture is a render drawn for the demo (public/stock, CREDITS.md), never the supplier's photo, so it's
 * credited as that rather than with production's "© supplier, via link" (core/stock.ts imageCredit).
 */
export const DEMO_PICTURE_CREDIT = "drawn for the demo";
const supplierName = (host: string | null) => (host ? (SUPPLIERS.find((s) => s.hostname === host)?.name ?? host) : null);

// ---------------------------------------------------------------- the made-up catalogue

type Seed = [name: string, category: string, host: string, pic: string, baseUnit: string, packLabel: string, packUnits: number, priceEur: number, vat: number];
const C = "clinicsupplies.example", M = "medstock.example", P = "physiowholesale.example";
const SEED: Seed[] = [
  ["Couch roll, 50cm", "Couch & linen", C, "couch-roll", "roll", "Box of 9 rolls", 9, 31.2, 23],
  ["Disposable pillow covers", "Couch & linen", M, "pillow", "cover", "Pack of 100", 100, 16.5, 23],
  ["Hand towels, white", "Couch & linen", M, "towel", "towel", "Pack of 12", 12, 27.0, 23],
  ["Bath towels, grey", "Couch & linen", M, "towel-grey", "towel", "Pack of 6", 6, 38.4, 23],
  ["Fitted couch cover, teal", "Couch & linen", P, "cover", "cover", "Single cover", 1, 34.0, 23],
  ["Kinesiology tape 5cm x 5m, blue", "Tape", C, "tape-blue", "roll", "Box of 6 rolls", 6, 39.0, 23],
  ["Kinesiology tape 5cm x 5m, beige", "Tape", C, "tape-beige", "roll", "Box of 6 rolls", 6, 39.0, 23],
  ["Rigid strapping tape 38mm", "Tape", P, "tape-white", "roll", "Box of 12 rolls", 12, 22.8, 23],
  ["Foam underwrap 7cm", "Tape", P, "tape-white", "roll", "Pack of 12 rolls", 12, 14.4, 23],
  ["Cohesive bandage 7.5cm", "Tape", C, "bandage", "bandage", "Box of 12", 12, 18.6, 23],
  ["Ultrasound gel, 5 litre", "Gels & lotions", C, "tub", "tub", "Single 5 litre tub", 1, 19.95, 23],
  ["Massage lotion, 1 litre pump", "Gels & lotions", M, "bottle", "bottle", "Single bottle", 1, 21.5, 23],
  ["Shockwave coupling gel 250ml", "Gels & lotions", C, "gel-bottle", "bottle", "Box of 12 bottles", 12, 36.0, 23],
  ["Hand sanitiser 500ml", "Gels & lotions", M, "sanitiser", "bottle", "Pack of 6", 6, 24.0, 23],
  ["Nitrile gloves, medium", "PPE", C, "gloves", "glove", "Box of 100", 100, 8.9, 23],
  ["Nitrile gloves, large", "PPE", C, "gloves-purple", "glove", "Box of 100", 100, 8.9, 23],
  ["Face masks, type IIR", "PPE", M, "mask", "mask", "Box of 50", 50, 9.5, 23],
  ["Disposable aprons", "PPE", M, "apron", "apron", "Roll of 200", 200, 17.8, 23],
  ["Surface disinfectant wipes", "Wipes", C, "wipes", "wipe", "Tub of 200 wipes", 200, 12.4, 23],
  ["Alcohol skin wipes", "Wipes", C, "wipes", "wipe", "Box of 100", 100, 4.6, 23],
  ["Exercise band, light (yellow)", "Exercise", P, "band-yellow", "band", "Pack of 10 bands", 10, 18.0, 23],
  ["Exercise band, medium (red)", "Exercise", P, "band-red", "band", "Pack of 10 bands", 10, 18.0, 23],
  ["Exercise band, heavy (green)", "Exercise", P, "band-green", "band", "Pack of 10 bands", 10, 19.5, 23],
  ["Hand therapy putty, soft", "Exercise", P, "putty", "tub", "Pack of 6 tubs", 6, 21.0, 23],
  ["Foam roller 45cm", "Exercise", P, "roller", "roller", "Single roller", 1, 16.0, 23],
  ["Massage ball 8cm", "Exercise", C, "ball", "ball", "Single ball", 1, 6.5, 23],
  ["Acupuncture needles 0.25 x 30mm", "Clinic", M, "needles", "needle", "Box of 100", 100, 11.9, 13.5],
  ["Sharps bin, 1 litre", "Clinic", M, "sharps", "bin", "Single bin", 1, 3.9, 23],
  ["Instant ice packs", "Clinic", C, "ice", "pack", "Box of 24", 24, 26.4, 23],
  ["TENS electrode pads 5x5cm", "Clinic", P, "electrodes", "pad", "Pack of 4 pads", 4, 7.5, 23],
];

/** Who did what in the made-up history: the three people you can be, plus two more therapists. */
const PEOPLE = {
  joan: { id: "staff_joan", name: "Joan Walsh" },
  ruth: { id: "staff_ruth", name: "Ruth Doyle" },
  sarah: { id: "staff_sarah", name: "Sarah Byrne" },
  mark: { id: "staff_mark", name: "Mark Ryan" },
  lucy: { id: "staff_lucy", name: "Lucy Chen" },
};

export function seedStock(now: number): StockStore {
  const s: StockStore = { items: [], events: [], sessions: [], seq: 0 };
  const ago = (days: number, hours = 0) => new Date(now - days * 86_400_000 - hours * 3_600_000).toISOString();
  SEED.forEach(([name, category, host, pic, baseUnit, packLabel, packUnits, priceEur, vat], i) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const productUrl = host === C ? `https://${host}/products/${slug}` : host === M ? `https://${host}/product/${slug}/` : `https://${host}/${slug}`;
    s.items.push({
      id: `st${String(i + 1).padStart(2, "0")}`,
      name, category, supplierHost: host, productUrl, variantId: host === C ? String(8000 + i) : null, sku: `${slug.slice(0, 3).toUpperCase()}-${packUnits}`,
      baseUnit, packLabel, packUnits, packChecked: true, priceCents: Math.round(priceEur * 100), currency: "EUR", vatBasis: host === P ? "ex" : "inc", vatRate: vat,
      linkOnly: false, discontinued: false, image: `/stock/${pic}.webp`, imageSourceUrl: `https://${host}/images/${pic}.webp`, imageCredit: DEMO_PICTURE_CREDIT,
    });
  });
  const ev = (itemId: string, kind: StockEvent["kind"], at: string, who: { id: string; name: string }, o: Partial<StockEvent> = {}) => {
    const e: StockEvent = { id: `ev${++s.seq}`, seq: s.seq, itemId, kind, qty: null, left: null, part: false, userId: who.id, userName: who.name, at, foldsInto: null, sessionId: null, undoes: null, ...o };
    s.events.push(e);
    return e;
  };
  // A full count ten days ago and a quick one on Monday, by reception, for everything except the last three.
  const counted = s.items.slice(0, -3);
  const big = { id: "cs1", startedAt: ago(10, 3), finishedAt: ago(10, 2), itemIds: counted.map((x) => x.id), by: PEOPLE.joan.name };
  s.sessions.push(big);
  counted.forEach((it, i) => ev(it.id, "count", ago(10, 2.5), PEOPLE.joan, { qty: Math.max(1, Math.round(it.packUnits * (1.5 + ((i * 7) % 5) / 2))), sessionId: big.id }));
  // Deliveries since: some whole, two in part (the rest of the order still to come).
  ev("st15", "delivery", ago(6, 4), PEOPLE.joan, { qty: 300, part: true });
  ev("st19", "delivery", ago(5, 2), PEOPLE.joan, { qty: 400 });
  ev("st06", "delivery", ago(3, 5), PEOPLE.ruth, { qty: 12, part: true });
  ev("st11", "delivery", ago(2, 1), PEOPLE.joan, { qty: 2 });
  // Running low and out, from around the clinic, with "about how many left".
  ev("st01", "low_tap", ago(1, 3), PEOPLE.sarah, { left: "1" }); // couch roll
  ev("st01", "low_tap", ago(0, 5), PEOPLE.mark, { foldsInto: "ev" + (s.seq) });
  ev("st16", "out_tap", ago(0, 2), PEOPLE.lucy, { left: "0" }); // large gloves
  ev("st13", "out_tap", ago(2, 6), PEOPLE.sarah); // shockwave gel
  ev("st07", "low_tap", ago(1, 8), PEOPLE.mark, { left: "few" }); // beige tape
  ev("st24", "low_tap", ago(3, 1), PEOPLE.lucy, { left: "few" }); // putty
  ev("st29", "low_tap", ago(0, 1), PEOPLE.joan); // ice packs
  // A tap someone undid straight away.
  const oops = ev("st20", "out_tap", ago(4, 2), PEOPLE.mark);
  ev("st20", "undo", ago(4, 2), PEOPLE.mark, { undoes: oops.id });
  return s;
}

const storeOf = (db: { stock?: StockStore }, now: number): StockStore => (db.stock ??= seedStock(now));

// ---------------------------------------------------------------- what staff see

function view(it: StockItem, all: StockEvent[], role: StockRole, viewerId: string | null): ItemView {
  const undone = new Set(all.filter((e) => e.kind === "undo").map((e) => e.undoes));
  const events = all.filter((e) => e.kind !== "undo" && e.itemId === it.id).map((e) => ({ ...e, undone: undone.has(e.id) }));
  const live = events.filter((e) => !e.undone);
  const counts = live.filter((e) => e.kind === "count");
  const last = counts[counts.length - 1];
  const sinceCount = live.filter((e) => !last || e.at > last.at);
  const delivered = sinceCount.filter((e) => e.kind === "delivery").reduce((s, e) => s + (e.qty ?? 0), 0);
  // The open flag: the newest Running low / We're out that nothing since has answered (a delivery or a count).
  const taps = sinceCount.filter((e) => (e.kind === "low_tap" || e.kind === "out_tap") && !e.foldsInto);
  const lastIn = [...sinceCount].reverse().find((e) => e.kind === "delivery");
  const open = [...taps].reverse().find((t) => !lastIn || t.at > lastIn.at);
  // "About how many left", added after the tap, is a row folded into it: the newest one wins.
  const leftOf = (id: string, own: LeftHint | null) => [...live].reverse().find((e) => e.foldsInto === id && e.left)?.left ?? own;
  const flag: Flag | null = open
    ? { id: open.id, kind: open.kind as FlagKind, by: open.userName, at: open.at, left: leftOf(open.id, open.left), more: live.filter((e) => e.foldsInto === open.id && !e.left).length, byYou: !!viewerId && open.userId === viewerId }
    : null;
  const history = events
    .filter((e) => !(e.foldsInto && e.left))
    .slice(-12)
    .reverse()
    .map((e) => ({ id: e.id, kind: e.kind, qty: e.qty, part: e.part, by: e.userName, at: e.at, undone: e.undone, folded: !!e.foldsInto }));
  const sup = SUPPLIERS.find((s) => s.hostname === it.supplierHost);
  return withoutPrices<ItemView>(
    {
      id: it.id, name: it.name, category: it.category, packLabel: it.packLabel, packUnits: it.packUnits, baseUnit: it.baseUnit, supplierName: supplierName(it.supplierHost),
      hasImage: !!it.image, imageUrl: it.image, imageCredit: it.imageCredit, linkOnly: it.linkOnly, discontinued: it.discontinued,
      deleted: it.deletedAt ? { at: it.deletedAt, by: it.deletedByName ?? "someone" } : null,
      lastCount: last ? { qty: last.qty ?? 0, at: last.at, by: last.userName } : null, deliveredSinceCount: delivered, flag, history,
      priceCents: it.priceCents, currency: it.currency, vatBasis: it.vatBasis, vatRate: it.vatRate, productUrl: it.productUrl, variantId: it.variantId, sku: it.sku,
      imageSourceUrl: it.imageSourceUrl, packChecked: it.packChecked, supplierThresholdCents: sup?.freeThresholdCents ?? null, supplierFeeCents: sup?.deliveryFeeCents ?? null,
    },
    role
  );
}

export function listItems(db: { stock?: StockStore }, now: number, role: StockRole, viewerId: string | null): ItemView[] {
  const s = storeOf(db, now);
  return s.items
    .filter((i) => !i.discontinued && !i.deletedAt)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((i) => view(i, s.events, role, viewerId));
}

export function itemView(db: { stock?: StockStore }, now: number, id: string, role: StockRole, viewerId: string | null): ItemView | null {
  const s = storeOf(db, now);
  const it = s.items.find((i) => i.id === id);
  return it ? view(it, s.events, role, viewerId) : null;
}

// ---------------------------------------------------------------- capture

function add(s: StockStore, now: number, actor: Actor, itemId: string, kind: StockEvent["kind"], o: Partial<StockEvent> = {}): StockEvent {
  const e: StockEvent = { id: `ev${++s.seq}`, seq: s.seq, itemId, kind, qty: null, left: null, part: false, userId: actor.id, userName: actor.name, at: new Date(now).toISOString(), foldsInto: null, sessionId: null, undoes: null, ...o };
  s.events.push(e);
  return e;
}
/** A deleted item takes no flags, deliveries or counts (production: `and deleted_at is null`). */
const mustExist = (s: StockStore, itemId: string) => {
  if (!s.items.some((i) => i.id === itemId && !i.deletedAt)) throw new StockError("That item isn't in the shop.", 404);
};
const isUndone = (s: StockStore, id: string) => s.events.some((e) => e.kind === "undo" && e.undoes === id);

/** Running low / We're out. A second tap of the same kind within 48h folds into the first (logged, but no new flag). */
export function flag(db: { stock?: StockStore }, now: number, actor: Actor, itemId: string, input: { kind: FlagKind; left?: LeftHint }) {
  const s = storeOf(db, now);
  mustExist(s, itemId);
  const taps = s.events
    .filter((e) => e.itemId === itemId && e.kind === input.kind && !(e.foldsInto && e.left))
    .map((e) => ({ id: e.id, at: new Date(e.at), foldsInto: e.foldsInto, undone: isUndone(s, e.id) }));
  const target = foldTarget(taps, new Date(now));
  const e = add(s, now, actor, itemId, input.kind, { left: input.left ?? null, foldsInto: target });
  return { id: e.id, foldsInto: target };
}

/** "About how many left?" after a tap: a new row folded into the tap (the tap itself is never edited). */
export function addLeftHint(db: { stock?: StockStore }, now: number, actor: Actor, eventId: string, left: LeftHint) {
  const s = storeOf(db, now);
  const e = s.events.find((x) => x.id === eventId);
  if (!e || (e.kind !== "low_tap" && e.kind !== "out_tap")) throw new StockError("That flag isn't there any more.", 404);
  if (e.userId !== actor.id) throw new StockError("You can only add to your own flag.", 403);
  add(s, now, actor, e.itemId, e.kind, { left, foldsInto: e.foldsInto ?? e.id });
}

export function logDelivery(db: { stock?: StockStore }, now: number, actor: Actor, itemId: string, input: { qty: number; part: boolean }) {
  if (!Number.isInteger(input.qty) || input.qty <= 0 || input.qty > 100000) throw new StockError("How many arrived? A whole number above 0.");
  const s = storeOf(db, now);
  mustExist(s, itemId);
  return { id: add(s, now, actor, itemId, "delivery", { qty: input.qty, part: input.part }).id };
}

/** Undo: a new `undo` row pointing at the event. Your own events only, or any for an owner. Never twice. */
export function undo(db: { stock?: StockStore }, now: number, actor: Actor, eventId: string) {
  const s = storeOf(db, now);
  const e = s.events.find((x) => x.id === eventId);
  if (!e || e.kind === "undo") throw new StockError("There's nothing to undo.", 404);
  if (e.userId !== actor.id && !actor.owner) throw new StockError("You can only undo your own changes.", 403);
  if (!isUndone(s, eventId)) add(s, now, actor, e.itemId, "undo", { undoes: eventId });
}

export function startCount(db: { stock?: StockStore }, now: number, actor: Actor, itemIds: string[]) {
  const s = storeOf(db, now);
  const id = `cs${++s.seq}`;
  s.sessions.push({ id, startedAt: new Date(now).toISOString(), finishedAt: null, itemIds, by: actor.name });
  return { id };
}

/** One item counted: saved at once (auto-save), in base units. Counting it again in the same session adds a row; the newest wins. */
export function saveCount(db: { stock?: StockStore }, now: number, actor: Actor, sessionId: string, itemId: string, qty: number) {
  if (!Number.isInteger(qty) || qty < 0 || qty > 100000) throw new StockError("How many are there? A whole number, 0 or more.");
  const s = storeOf(db, now);
  mustExist(s, itemId);
  if (!s.sessions.some((x) => x.id === sessionId)) throw new StockError("That count isn't there any more. Start a new one.", 404);
  return { id: add(s, now, actor, itemId, "count", { qty, sessionId }).id };
}

/** The end of a count: only the big differences, for a light second look. Expected = the last count + deliveries since. */
export function finishCount(db: { stock?: StockStore }, now: number, sessionId: string): Difference[] {
  const s = storeOf(db, now);
  const session = s.sessions.find((x) => x.id === sessionId);
  if (!session) throw new StockError("That count isn't there any more.", 404);
  session.finishedAt ??= new Date(now).toISOString();
  const latest = new Map<string, number>();
  for (const e of s.events) if (e.sessionId === sessionId && e.kind === "count" && !isUndone(s, e.id)) latest.set(e.itemId, e.qty ?? 0);
  const out: Difference[] = [];
  for (const [itemId, qty] of latest) {
    const before = s.events.filter((e) => e.itemId === itemId && e.kind !== "undo" && !isUndone(s, e.id) && e.sessionId !== sessionId && e.at < session.startedAt);
    const prev = [...before].reverse().find((e) => e.kind === "count");
    if (!prev) continue;
    const expected = (prev.qty ?? 0) + before.filter((e) => e.kind === "delivery" && e.at > prev.at).reduce((t, e) => t + (e.qty ?? 0), 0);
    const it = s.items.find((i) => i.id === itemId)!;
    if (bigDifference(expected, qty)) out.push({ itemId, name: it.name, expected, counted: qty, baseUnit: it.baseUnit });
  }
  return out;
}

// ---------------------------------------------------------------- the catalogue (owners)

export type ItemInput = Partial<Omit<StockItem, "id">> & { name: string; imageUrl?: string | null };

export function createItem(db: { stock?: StockStore }, now: number, input: ItemInput) {
  const s = storeOf(db, now);
  const host = input.productUrl ? new URL(input.productUrl).hostname.replace(/^www\./, "") : null;
  const picture = input.linkOnly ? null : pictureFor(input.imageUrl);
  const it: StockItem = {
    id: `st${++s.seq}`,
    name: input.name.trim(),
    category: input.category?.trim() || "Other",
    supplierHost: host,
    productUrl: input.productUrl ?? null,
    variantId: input.variantId ?? null,
    sku: input.sku ?? null,
    baseUnit: input.baseUnit?.trim() || "unit",
    packLabel: input.packLabel?.trim() ?? "",
    packUnits: input.packUnits ?? 1,
    packChecked: true,
    priceCents: input.priceCents ?? null,
    currency: "EUR",
    vatBasis: input.vatBasis ?? "unknown",
    vatRate: input.vatRate ?? null,
    linkOnly: !!input.linkOnly,
    discontinued: false,
    image: picture,
    imageSourceUrl: picture ? (input.imageUrl ?? null) : null,
    imageCredit: picture ? DEMO_PICTURE_CREDIT : null,
  };
  s.items.push(it);
  return { id: it.id, imageNote: input.imageUrl && !picture && !input.linkOnly ? "The picture couldn't be fetched. Add one with Upload a picture." : null };
}

const EDITABLE = ["name", "category", "baseUnit", "packLabel", "packUnits", "packChecked", "priceCents", "vatBasis", "vatRate", "discontinued"] as const;
export function updateItem(db: { stock?: StockStore }, now: number, id: string, patch: Record<string, unknown>) {
  const it = storeOf(db, now).items.find((i) => i.id === id);
  if (!it) throw new StockError("That item isn't in the shop.", 404);
  for (const k of EDITABLE) if (patch[k] !== undefined) (it as Record<string, unknown>)[k] = patch[k];
}

/** Replace (the picture at a link) or Remove (null). Demo: only the sample suppliers' pictures can be "fetched". */
export function setImage(db: { stock?: StockStore }, now: number, id: string, imageUrl: string | null) {
  const it = storeOf(db, now).items.find((i) => i.id === id);
  if (!it) throw new StockError("That item isn't in the shop.", 404);
  if (imageUrl == null) {
    it.image = it.imageSourceUrl = it.imageCredit = null;
    return;
  }
  const picture = pictureFor(imageUrl);
  if (!picture) throw new StockError("In the demo only pictures from the sample suppliers can be used, e.g. https://clinicsupplies.example/cdn/box.svg.");
  it.image = picture;
  it.imageSourceUrl = imageUrl;
  it.imageCredit = DEMO_PICTURE_CREDIT;
}

export const AMAZON_PICTURE = "Amazon pictures aren't copied. You can upload your own.";

/**
 * Upload a picture (owners): already checked by its first bytes and shrunk to a 600px WebP in the browser
 * (demo/uploads.ts), kept in this browser's storage. Amazon items may have one: only fetching Amazon's own is refused.
 */
export function setUploadedImage(db: { stock?: StockStore }, now: number, id: string, dataUrl: string, credit: string) {
  const it = storeOf(db, now).items.find((i) => i.id === id && !i.deletedAt);
  if (!it) throw new StockError("That item isn't in the shop.", 404);
  it.image = dataUrl;
  it.imageSourceUrl = null;
  it.imageCredit = credit;
}

/** Owners: Delete is a soft delete (the item leaves every list; its history stays). Restore undoes it. A second click changes nothing. */
export function setDeleted(db: { stock?: StockStore }, now: number, actor: Actor, id: string, del: boolean): { name: string } {
  const it = storeOf(db, now).items.find((i) => i.id === id);
  if (!it) throw new StockError("That item isn't in the shop.", 404);
  if (!!it.deletedAt === del) return { name: it.name };
  it.deletedAt = del ? new Date(now).toISOString() : null;
  it.deletedByName = del ? actor.name : null;
  return { name: it.name };
}
