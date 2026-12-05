/**
 * The stock shop's pure rules (1 Dec 2026, phases 0–2). No I/O; unit-tested in tests/core/stock.test.ts. In production
 * the database side is lib/stock.ts and the link fetcher lib/stock-import.ts; in the demo, demo/server/stock.ts, with
 * made-up supplier pages instead of fetching real ones.
 */
import type { Permission } from "./roles.ts";

export type VatBasis = "inc" | "ex" | "unknown";
export type StockRole = "owner" | "reception" | "therapist";
export type FlagKind = "low_tap" | "out_tap";
export type LeftHint = "0" | "1" | "few";

/** Who someone is in the shop: therapists flag; reception also logs deliveries and counts; owners see prices and run the catalogue. */
export function stockRole(permissions: readonly Permission[]): StockRole | null {
  if (permissions.includes("stock:manage")) return "owner";
  if (permissions.includes("stock:receive")) return "reception";
  if (permissions.includes("stock:flag")) return "therapist";
  return null;
}

/**
 * Fields only owners get: prices, and the supplier's own page and codes (which show the price there). Removed on the
 * server, before anything is sent.
 */
export const PRICE_FIELDS = ["priceCents", "currency", "vatBasis", "vatRate", "supplierThresholdCents", "supplierFeeCents", "productUrl", "variantId", "sku", "imageSourceUrl"] as const;
export function withoutPrices<T extends object>(o: T, role: StockRole): T {
  if (role === "owner") return o;
  const copy = { ...o } as Record<string, unknown>;
  for (const f of PRICE_FIELDS) delete copy[f];
  return copy as T;
}

// ---------------------------------------------------------------- flags and counts

/** A second Running low / We're out on the same item within this many hours folds into the first. */
export const FOLD_HOURS = 48;

/** The open flag a new tap folds into: the newest tap on this item from the last 48h that isn't itself folded or undone. */
export function foldTarget(taps: { id: string; at: Date; foldsInto: string | null; undone: boolean }[], now: Date): string | null {
  const since = now.getTime() - FOLD_HOURS * 3600e3;
  const open = taps.filter((t) => !t.foldsInto && !t.undone && t.at.getTime() >= since && t.at.getTime() <= now.getTime());
  open.sort((a, b) => b.at.getTime() - a.at.getTime());
  return open[0]?.id ?? null;
}

/** "2h ago", "yesterday", "3 days ago": whole units, never decimals. */
export function ago(at: Date, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - at.getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** Until Forecast v2 (phase 4) exists, this is all an item says about its stock. No forecast is faked. */
export function countedLine(lastCountAt: Date | null, now: Date): string {
  if (!lastCountAt) return "Not counted yet";
  const days = Math.floor((now.getTime() - lastCountAt.getTime()) / 86400e3);
  return days <= 0 ? "Last counted today" : days === 1 ? "Last counted yesterday" : `Last counted ${days} days ago`;
}

/**
 * The light review at the end of a count: only differences big enough to be worth a second look.
 * Expected = last count + deliveries since. Using stock is normal, so only a count well above expected (an unlogged
 * delivery?) or far below it is shown.
 */
export function bigDifference(expected: number | null, counted: number): boolean {
  if (expected === null) return false;
  const diff = counted - expected;
  if (diff > 0) return diff >= Math.max(2, expected * 0.25);
  return -diff >= Math.max(3, expected * 0.5);
}

/** Boxes | Units in count mode: what the stepper shows, and the base units saved. */
export const toBase = (n: number, mode: "packs" | "units", packUnits: number) => (mode === "packs" ? n * packUnits : n);

// ---------------------------------------------------------------- pack size

const COUNT_WORDS = "pcs|pieces|piece|rolls|roll|pairs|pair|wipes|gloves|sheets|towels|tubs|bottles|units|sachets|strips|pads|bags|covers|masks|needles|electrodes";
const MEASURE_AFTER = /^\s*(cm|mm|ml|kg|m)\b/i;

/**
 * How many base units are in one pack, from a product title or variant. Numbers next
 * to cm, mm, m, ml or kg are sizes, never counts ("5cm x 5m"). Nothing found: 1, with `found: false` so the form
 * says "please check". Either way the result is shown for confirmation before it's saved.
 */
export function parsePackSize(text: string): { units: number; found: boolean; match: string | null } {
  const patterns = [
    /\b(?:box|pack|case|bag|tub|carton)\s+of\s+(\d{1,5})\b/gi,
    /\b(\d{1,5})\s*\/\s*(?:box|pack|case|bag)\b/gi,
    new RegExp(`\\b(\\d{1,5})\\s*(?:x\\s*)?(?:${COUNT_WORDS})\\b`, "gi"),
    /\b(\d{1,5})\s*(?:per|a)\s+(?:box|pack|case)\b/gi,
    /\b(?:x|×)\s*(\d{1,5})\b(?!\s*(?:cm|mm|ml|kg|m)\b)/gi,
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const at = (m.index ?? 0) + m[0].indexOf(m[1]);
      const after = text.slice(at + m[1].length);
      // A size ("5cm"), or part of a decimal ("13.7m"), is never a count.
      if (MEASURE_AFTER.test(after) || /^[.,]\d/.test(after) || /[\d.,]$/.test(text.slice(0, at))) continue;
      const units = Number(m[1]);
      if (units >= 1 && units <= 10000) return { units, found: true, match: m[0].trim() };
    }
  }
  return { units: 1, found: false, match: null };
}

// ---------------------------------------------------------------- links

/** The supplier's hostname, from the pasted address itself: the only reliable supplier field. */
export function linkHost(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}
export const isAmazonHost = (host: string) => /(^|\.)amazon\.(ie|co\.uk|com|de|fr|es|it)$/.test(host) || host === "amzn.eu" || host === "amzn.to";
export const shopifyHandle = (raw: string) => new URL(raw).pathname.match(/\/products\/([^/?#.]+)/)?.[1] ?? null;

/** A public internet address, never the Hub's own network (SSRF guard). Anything that isn't a plain IP is refused. */
export function isPublicIp(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i);
  if (v4) {
    const [a, b, c] = v4.slice(1, 4).map(Number);
    if (v4.slice(1).some((p) => Number(p) > 255)) return false;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
    if (a === 169 && b === 254) return false; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (!ip.includes(":")) return false;
  const low = ip.toLowerCase();
  if (low === "::" || low === "::1") return false;
  if (/^f[cd]/.test(low) || /^fe[89ab]/.test(low) || /^ff/.test(low)) return false; // unique-local, link-local, multicast
  if (low.startsWith("64:ff9b:") || low.startsWith("2001:db8") || low.startsWith("::ffff:")) return false;
  return true;
}

/** A 403/429/503, or a bot check, means: switch to typing it in. Never a way round it. */
export function looksBlocked(status: number, body: string): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  return /cf-chl|challenge-platform|Just a moment\.\.\.|captcha|Attention Required|px-captcha|_Incapsula_/i.test(body.slice(0, 20000));
}

// ---------------------------------------------------------------- what a product page says

export type ImportSource = "shopify-js" | "shopify-json" | "json-ld" | "open-graph" | "manual";
export type Draft = {
  productUrl: string;
  hostname: string;
  source: ImportSource;
  name: string;
  priceCents: number | null;
  currency: string;
  vatBasis: VatBasis;
  imageUrl: string | null;
  variantId: string | null;
  sku: string | null;
  packUnits: number;
  packFound: boolean;
  packMatch: string | null;
  /** Amazon: no image, price by hand. */
  linkOnly: boolean;
  /** Why it fell back to typing in, in plain words. */
  note?: string;
};

/** "9.99", "1,234.50", 9.99 → cents. Anything odd → null. */
export function toCents(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/[€£$\s]/g, "").replace(/,(?=\d{3}\b)/g, "");
  if (!/^\d+(\.\d+)?$/.test(s.replace(",", "."))) return null;
  return Math.round(Number(s.replace(",", ".")) * 100);
}
const https = (u: unknown): string | null => {
  if (typeof u !== "string" || !u) return null;
  const abs = u.startsWith("//") ? `https:${u}` : u;
  return /^https:\/\//i.test(abs) ? abs : null;
};
const text = (v: unknown) => (typeof v === "string" ? decodeEntities(v).replace(/\s+/g, " ").trim() : "");
export function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

type Variant = { id?: unknown; title?: unknown; price?: unknown; sku?: unknown; option1?: unknown; option2?: unknown; option3?: unknown };
/** The variant the link names (?variant=…), else the first. */
const pickVariant = (variants: Variant[] | undefined, wanted: string | null) => (variants ?? []).find((v) => wanted && String(v.id) === wanted) ?? variants?.[0];
const packFrom = (...parts: unknown[]) => parsePackSize(parts.map(text).filter((p) => p && p !== "Default Title").join(" · "));

/** Shopify's Ajax Product API, /products/{handle}.js: prices in integer cents, images starting //. */
export function fromShopifyJs(j: any, base: { productUrl: string; hostname: string }, variantWanted: string | null): Draft | null {
  if (!j || typeof j !== "object" || !j.title) return null;
  const v = pickVariant(j.variants, variantWanted);
  const pack = packFrom(j.title, v?.title, v?.option1, v?.option2, v?.option3);
  const img = (v as any)?.featured_image?.src ?? j.featured_image ?? j.images?.[0];
  return {
    ...base,
    source: "shopify-js",
    name: text(j.title) + (v?.title && v.title !== "Default Title" ? ` (${text(v.title)})` : ""),
    priceCents: typeof v?.price === "number" ? v.price : typeof j.price === "number" ? j.price : null,
    currency: "EUR",
    vatBasis: "unknown",
    imageUrl: https(img),
    variantId: v?.id != null ? String(v.id) : null,
    sku: text(v?.sku) || null,
    packUnits: pack.units,
    packFound: pack.found,
    packMatch: pack.match,
    linkOnly: false,
  };
}

/** The fallback, /products/{handle}.json: prices are decimal strings ("9.99"). */
export function fromShopifyJson(j: any, base: { productUrl: string; hostname: string }, variantWanted: string | null): Draft | null {
  const p = j?.product;
  if (!p?.title) return null;
  const v = pickVariant(p.variants, variantWanted);
  const pack = packFrom(p.title, v?.title, v?.option1, v?.option2, v?.option3);
  const img = p.images?.find((i: any) => (i.variant_ids ?? []).map(String).includes(String(v?.id)))?.src ?? p.image?.src ?? p.images?.[0]?.src;
  return {
    ...base,
    source: "shopify-json",
    name: text(p.title) + (v?.title && v.title !== "Default Title" ? ` (${text(v.title)})` : ""),
    priceCents: toCents(v?.price),
    currency: "EUR",
    vatBasis: "unknown",
    imageUrl: https(img),
    variantId: v?.id != null ? String(v.id) : null,
    sku: text(v?.sku) || null,
    packUnits: pack.units,
    packFound: pack.found,
    packMatch: pack.match,
    linkOnly: false,
  };
}

/** Every schema.org Product or ProductGroup on the page, through @graph wrappers and arrays (not inside a group's hasVariant). */
export function jsonLdProducts(html: string): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const type = n["@type"];
    const types = Array.isArray(type) ? type : [type];
    if (types.includes("Product") || types.includes("ProductGroup")) out.push(n);
    if (n["@graph"]) walk(n["@graph"]);
  };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()));
    } catch {
      // A broken block on someone else's page: skip it.
    }
  }
  return out;
}

/**
 * schema.org Product: offers.price (Google's choice), offers as an array or AggregateOffer (lowPrice), image as
 * string/array/object. A ProductGroup (Magento shops, sizes as variants): its first variant's offer,
 * with the group's name and the variant's size.
 */
export function fromJsonLd(html: string, base: { productUrl: string; hostname: string }): Draft | null {
  const found = jsonLdProducts(html)[0];
  if (!found?.name) return null;
  const variant = found["@type"] === "ProductGroup" || (Array.isArray(found["@type"]) && found["@type"].includes("ProductGroup")) ? [].concat(found.hasVariant ?? [])[0] as any : null;
  const size = variant ? text(variant.size) : "";
  const p = variant ? { ...variant, name: size ? `${text(found.name)} (${size})` : text(found.name), image: variant.image ?? found.image } : found;
  const offers = Array.isArray(p.offers) ? p.offers : p.offers ? [p.offers] : [];
  const offer = offers[0] ?? {};
  const spec = Array.isArray(offer.priceSpecification) ? offer.priceSpecification[0] : offer.priceSpecification;
  const price = toCents(offer.price ?? offer.lowPrice ?? spec?.price);
  const vatFlag = spec?.valueAddedTaxIncluded;
  const img = Array.isArray(p.image) ? p.image[0] : p.image;
  const pack = packFrom(p.name, typeof p.description === "string" ? p.description.slice(0, 300) : "");
  return {
    ...base,
    source: "json-ld",
    name: text(p.name),
    priceCents: price,
    currency: text(offer.priceCurrency ?? spec?.priceCurrency) || "EUR",
    vatBasis: vatFlag === true || vatFlag === "true" ? "inc" : vatFlag === false || vatFlag === "false" ? "ex" : "unknown",
    imageUrl: https(typeof img === "object" ? (img?.url ?? img?.contentUrl) : img),
    variantId: null,
    sku: text(p.sku) || null,
    packUnits: pack.units,
    packFound: pack.found,
    packMatch: pack.match,
    linkOnly: false,
    ...(variant ? { note: "This product comes in more than one size or option. Check it's the one you want." } : {}),
  };
}

const meta = (html: string, key: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key.replace(/[.:]/g, "\\$&")}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decodeEntities(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim() : "";
};

/** Open Graph and price meta tags: ranked last, because og:image is often a social-media crop. */
export function fromOpenGraph(html: string, base: { productUrl: string; hostname: string }): Draft | null {
  const name = meta(html, "og:title") || text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  if (!name) return null;
  const price = toCents(meta(html, "product:price:amount") || meta(html, "og:price:amount") || meta(html, "price"));
  const pack = packFrom(name);
  return {
    ...base,
    source: "open-graph",
    name,
    priceCents: price,
    currency: meta(html, "product:price:currency") || meta(html, "og:price:currency") || "EUR",
    vatBasis: "unknown",
    imageUrl: https(meta(html, "og:image:secure_url") || meta(html, "og:image")),
    variantId: null,
    sku: null,
    packUnits: pack.units,
    packFound: pack.found,
    packMatch: pack.match,
    linkOnly: false,
  };
}

/** Nothing usable: the form, with whatever is known. */
export const manualDraft = (base: { productUrl: string; hostname: string }, note: string, linkOnly = false): Draft => ({
  ...base,
  source: "manual",
  name: "",
  priceCents: null,
  currency: "EUR",
  vatBasis: linkOnly ? "inc" : "unknown",
  imageUrl: null,
  variantId: null,
  sku: null,
  packUnits: 1,
  packFound: false,
  packMatch: null,
  linkOnly,
  note,
});

/** "€14.50". Owners only ever see this. */
export const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

// ---------------------------------------------------------------- images

/**
 * The thumbnail's format: PNG, as the owners asked, for graphics and logos; WebP for a photo whose PNG
 * would be over ~150 KB. At most 600px; aim for under 60 KB.
 */
export const THUMB_MAX_PX = 600;
export const PNG_LIMIT_BYTES = 150 * 1024;
export const thumbFormat = (pngBytes: number): "image/png" | "image/webp" => (pngBytes > PNG_LIMIT_BYTES ? "image/webp" : "image/png");

/** "© Clinic Supplies Co, via link": the credit shown under every supplier photo. */
export const imageCredit = (supplierName: string) => `© ${supplierName}, via link`;
export const uploadCredit = (staffName: string) => `Uploaded by ${staffName}`;

/** Upload a picture: PNG, JPEG or WebP up to 5 MB, told apart by the file's first bytes (never its name or the browser's word). No SVG. */
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export function sniffImage(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const at = (i: number, ...v: number[]) => v.every((x, j) => b[i + j] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; // RIFF....WEBP
  return null;
}

/** A picture link the site wouldn't hand over (403, 503, a bot check, or a dropped connection). */
export const PICTURE_BLOCKED = "That site wouldn't let the Hub fetch the picture. Save it and use Upload a picture instead.";

// ---------------------------------------------------------------- status chips

export type ChipKey = "ok" | "soon" | "now" | "unknown" | "ordered" | "low" | "out";
/** Every chip pairs a shape and a word, never colour alone. OK / Order soon / Order now / Ordered arrive with Forecast v2 (phase 4) and the basket (phase 5). */
export const CHIPS: Record<ChipKey, { word: string; shape: string }> = {
  ok: { word: "OK", shape: "circle-check" },
  soon: { word: "Order soon", shape: "triangle" },
  now: { word: "Order now", shape: "diamond" },
  unknown: { word: "Not counted yet", shape: "dashed-circle" },
  ordered: { word: "Ordered", shape: "box-arrow" },
  low: { word: "Running low", shape: "triangle" },
  out: { word: "We're out", shape: "diamond" },
};

// ---------------------------------------------------------------- robots.txt

/**
 * Does this site's robots.txt let us fetch `path`? The rules for `*` (or for the Hub's own name, if named), longest match
 * wins, Allow beats Disallow on a tie; `*` and `$` as in Google's rules. A missing robots.txt allows everything.
 */
export function robotsAllows(robots: string, path: string, agent = "northbankhub"): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; pat: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [, k, v] = [m[0], m[1].toLowerCase(), m[2].trim()];
    if (k === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(v.toLowerCase());
      lastWasAgent = true;
    } else if ((k === "allow" || k === "disallow") && cur) {
      if (v) cur.rules.push({ allow: k === "allow", pat: v });
      lastWasAgent = false;
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.startsWith(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp("^" + r.pat.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$|\$$/, "$"));
    if (!re.test(path)) continue;
    if (!best || r.pat.length > best.len || (r.pat.length === best.len && r.allow)) best = { allow: r.allow, len: r.pat.length };
  }
  return best ? best.allow : true;
}
