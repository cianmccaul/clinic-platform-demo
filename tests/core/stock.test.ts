/**
 * Production's tests for the stock shop's pure rules (tests/stock.test.ts), REQ-STOCK-100 to 140. Where production
 * reads extracts of real supplier pages, these read the demo's made-up ones (demo/server/stock-pages.ts), in the same
 * three shapes: a Shopify shop's JSON, a WooCommerce page's JSON-LD, and a Magento ProductGroup priced ex VAT.
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import {
  ago, bigDifference, countedLine, foldTarget, fromJsonLd, fromOpenGraph, fromShopifyJs, isAmazonHost, isPublicIp, linkHost, looksBlocked, parsePackSize,
  robotsAllows, shopifyHandle, stockRole, thumbFormat, toBase, toCents, withoutPrices,
} from "../../core/stock.ts";
import { PERMISSIONS, can, type Role } from "../../core/roles.ts";
import { featureVisible } from "../../core/features.ts";
import { SAMPLE_LINKS, importLink } from "../../demo/server/stock-pages.ts";

const perms = (role: Role) => PERMISSIONS.filter((p) => can(role, p));
/** The draft a pasted link gives (fails the test if it gave an error instead). */
const draftOf = (url: string) => {
  const r = importLink(url);
  if ("error" in r) throw new Error(r.error);
  return r.draft;
};

test("REQ-STOCK-100 pack size: counts found, sizes next to cm/mm/m/ml/kg ignored, nothing found = 1 to check", () => {
  assert.deepEqual(parsePackSize("Couch roll, box of 6"), { units: 6, found: true, match: "box of 6" });
  assert.equal(parsePackSize("Nitrile gloves medium 100/box").units, 100);
  assert.equal(parsePackSize("Kinesiology tape 5cm x 5m, 6 rolls").units, 6);
  assert.equal(parsePackSize("Alcohol wipes 200 wipes").units, 200);
  assert.equal(parsePackSize("Pack of 12 · 50ml").units, 12);
  for (const t of ["Kinesiology tape 5cm x 5m", "Ultrasound gel 5L tub 250ml", "Couch roll 50m", "Weight 2kg", "Tape 38mm x 13.7m"]) {
    assert.deepEqual(parsePackSize(t), { units: 1, found: false, match: null }, t);
  }
  assert.equal(parsePackSize("Massage ball 8cm Single Ball").found, false);
});

test("REQ-STOCK-101 the supplier comes from the hostname; https only; Amazon is link-only", () => {
  assert.equal(linkHost("https://www.physiowholesale.example/adjustable-dumbbell-set"), "physiowholesale.example");
  assert.equal(linkHost("https://clinicsupplies.example/products/hot-cold-gel-pack?variant=1"), "clinicsupplies.example");
  assert.equal(linkHost("http://medstock.example/product/x/"), null);
  assert.equal(linkHost("not a link"), null);
  assert.ok(isAmazonHost("amazon.ie") && isAmazonHost("amazon.co.uk") && !isAmazonHost("notamazon.ie"));
  assert.equal(shopifyHandle("https://clinicsupplies.example/collections/x/products/hot-cold-gel-pack?variant=5"), "hot-cold-gel-pack");
});

test("REQ-STOCK-102 SSRF guard: private, loopback, link-local and reserved addresses are refused", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::a00:1", "999.1.1.1"]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ["104.18.10.10", "23.227.38.65", "172.32.0.1", "2606:4700::6810:1"]) assert.equal(isPublicIp(ip), true, ip);
});

test("REQ-STOCK-103 a 403, 429, 503 or bot check means typing it in", () => {
  assert.ok(looksBlocked(429, "local_rate_limited"));
  assert.ok(looksBlocked(403, ""));
  assert.ok(looksBlocked(503, ""));
  assert.ok(looksBlocked(200, "<title>Just a moment...</title>"));
  assert.ok(!looksBlocked(200, "<html>a product</html>"));
});

test("REQ-STOCK-104 robots.txt: longest match wins, Allow beats Disallow on a tie, * and $ as Google reads them", () => {
  const robots = "User-agent: *\nDisallow: /wp-json/\nDisallow: /cart\nAllow: /cart/help$\nDisallow: /*?add-to-cart=\n\nUser-agent: SomeBot\nDisallow: /";
  assert.equal(robotsAllows(robots, "/wp-json/wc/store/v1/products?slug=x"), false);
  assert.equal(robotsAllows(robots, "/product/physio-roll/"), true);
  assert.equal(robotsAllows(robots, "/cart.js"), false);
  assert.equal(robotsAllows(robots, "/cart/help"), true);
  assert.equal(robotsAllows(robots, "/product/x?add-to-cart=3"), false);
  assert.equal(robotsAllows(robots, "/anything", "somebot"), false, "a group for that agent by name wins");
  assert.equal(robotsAllows("", "/anything"), true);
});

test("REQ-STOCK-110 a Shopify shop's .json: name with the variant, price, picture and variant ID (the demo's sample page)", () => {
  const r = importLink(SAMPLE_LINKS[0]);
  assert.ok(!("error" in r));
  const d = r.draft;
  assert.equal(d.source, "shopify-json");
  assert.equal(d.name, "Reusable Hot & Cold Gel Pack (Small, pack of 10)");
  assert.deepEqual([d.priceCents, d.variantId, d.packUnits, d.packFound, d.vatBasis], [2450, "7101", 10, true, "inc"]);
  assert.equal(r.preview, "/stock/hotpack.webp");
  assert.equal(draftOf(SAMPLE_LINKS[0].replace("7101", "7102")).priceCents, 2990, "?variant= picks that variant");
});

test("REQ-STOCK-111 Shopify .js (Ajax Product API): prices already in cents, // images made https", () => {
  const js = { title: "Couch Roll", featured_image: "//cdn.example/couch.png", variants: [{ id: 42, title: "Box of 6", price: 2520, sku: "CR-6" }] };
  const d = fromShopifyJs(js, { productUrl: "https://clinicsupplies.example/products/couch-roll", hostname: "clinicsupplies.example" }, null)!;
  assert.deepEqual([d.priceCents, d.imageUrl, d.variantId, d.packUnits, d.packFound], [2520, "https://cdn.example/couch.png", "42", 6, true]);
});

test("REQ-STOCK-112 a WooCommerce page: JSON-LD inside @graph, price inc VAT", () => {
  const d = draftOf(SAMPLE_LINKS[1]);
  assert.deepEqual([d.source, d.name, d.priceCents, d.currency, d.vatBasis, d.packUnits], ["json-ld", "Disposable Headrest Covers, pack of 100", 1840, "EUR", "inc", 100]);
});

test("REQ-STOCK-113 a Magento ProductGroup: the first size's ex-VAT price, with a note to check the size; Open Graph as the fallback", () => {
  const d = draftOf(SAMPLE_LINKS[2]);
  assert.equal(d.name, "Adjustable Dumbbell Set (2–10kg)");
  assert.equal(d.priceCents, 6450);
  assert.equal(d.vatBasis, "ex", "the page doesn't say; the supplier's setting (ex VAT) fills it in");
  assert.ok(d.note);
  const og = draftOf("https://medstock.example/product/treatment-couch-cover/");
  assert.deepEqual([og.source, og.priceCents, og.name], ["open-graph", 4200, "Fitted Treatment Couch Cover, teal"]);
  assert.equal(fromJsonLd("<html><head><title>x</title></head></html>", { productUrl: "https://x.example/", hostname: "x.example" }), null);
  assert.equal(fromOpenGraph("<html></html>", { productUrl: "https://x.example/", hostname: "x.example" }), null);
});

test("REQ-STOCK-114 any other link: the form to type in, saying it's simulated; Amazon is link-only", () => {
  const other = draftOf("https://www.example.com/products/anything");
  assert.equal(other.source, "manual");
  assert.match(other.note!, /simulated|only the sample/i);
  const amazon = draftOf("https://www.amazon.ie/dp/B000000");
  assert.deepEqual([amazon.linkOnly, amazon.imageUrl], [true, null]);
  assert.deepEqual(importLink("ftp://nope"), { error: "Paste the full link, starting https://." });
});

test("REQ-STOCK-120 roles: therapists flag only and never get prices or supplier links; reception also counts and receives", () => {
  assert.equal(stockRole(perms("therapist")), "therapist");
  assert.equal(stockRole(perms("admin")), "reception");
  assert.equal(stockRole(perms("owner")), "owner");
  assert.equal(stockRole(perms("superadmin")), "owner");
  const item = { id: "1", name: "Gel", priceCents: 1450, currency: "EUR", vatBasis: "inc", vatRate: 23, productUrl: "https://x", sku: "S", variantId: "1", imageSourceUrl: "https://y" };
  for (const role of ["therapist", "reception"] as const) {
    const out = JSON.stringify(withoutPrices(item, role));
    for (const leak of ["1450", "priceCents", "productUrl", "https://x", "vatRate", "imageSourceUrl"]) assert.ok(!out.includes(leak), `${role}: ${leak}`);
  }
  assert.equal(withoutPrices(item, "owner").priceCents, 1450);
});

test("REQ-STOCK-121 the switch: Off hides it from everyone, Trying shows owners only, On opens it to every role", () => {
  const off = { state: "off" as const }, trying = { state: "trying" as const }, on = { state: "on" as const };
  for (const role of ["therapist", "admin", "owner", "superadmin"] as const) assert.equal(featureVisible("stock-shop", { permissions: perms(role) }, off), false, role);
  assert.deepEqual((["therapist", "admin", "owner"] as const).map((r) => featureVisible("stock-shop", { permissions: perms(r) }, trying)), [false, false, true]);
  assert.deepEqual((["therapist", "admin", "owner"] as const).map((r) => featureVisible("stock-shop", { permissions: perms(r) }, on)), [true, true, true]);
  assert.equal(featureVisible("weekly-numbers", { permissions: perms("admin") }, on), false, "On means nothing for a feature that can't open");
});

test("REQ-STOCK-130 flags fold within 48h; plain 'last counted' wording; big count differences only", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const h = (n: number) => new Date(now.getTime() - n * 3600e3);
  assert.equal(foldTarget([{ id: "a", at: h(47), foldsInto: null, undone: false }], now), "a");
  assert.equal(foldTarget([{ id: "a", at: h(49), foldsInto: null, undone: false }], now), null);
  assert.equal(foldTarget([{ id: "a", at: h(2), foldsInto: null, undone: true }], now), null);
  assert.equal(foldTarget([{ id: "a", at: h(5), foldsInto: null, undone: false }, { id: "b", at: h(1), foldsInto: "a", undone: false }], now), "a");
  assert.equal(countedLine(null, now), "Not counted yet");
  assert.equal(countedLine(h(30), now), "Last counted yesterday");
  assert.equal(countedLine(h(24 * 9), now), "Last counted 9 days ago");
  assert.equal(ago(h(2), now), "2h ago");
  assert.equal(bigDifference(10, 3), true);
  assert.equal(bigDifference(10, 8), false);
  assert.equal(bigDifference(10, 14), true);
  assert.equal(bigDifference(null, 3), false);
  assert.equal(toBase(2, "packs", 6), 12);
  assert.equal(toBase(2, "units", 6), 2);
});

test("REQ-STOCK-140 thumbnails: PNG unless that would pass ~150 KB, then WebP; prices read as cents", () => {
  assert.equal(thumbFormat(40 * 1024), "image/png");
  assert.equal(thumbFormat(151 * 1024), "image/webp");
  assert.equal(toCents("1,234.50"), 123450);
  assert.equal(toCents(77.5), 7750);
  assert.equal(toCents("abc"), null);
});
