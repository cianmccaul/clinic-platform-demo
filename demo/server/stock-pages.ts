/**
 * "Paste link", simulated: the demo never fetches a real shop. These are made-up supplier pages, in the three shapes the
 * real importer reads (lib/stock-import.ts): a Shopify shop's product JSON, a WooCommerce page with schema.org JSON-LD,
 * and a Magento page whose JSON-LD is a ProductGroup with sizes, priced ex VAT. The real parsers in core/stock.ts read
 * them, exactly as they read a live page. Every supplier, product and price here is invented; the hosts are .example
 * addresses, which can never belong to anyone.
 */
import { fromJsonLd, fromOpenGraph, fromShopifyJs, fromShopifyJson, isAmazonHost, linkHost, manualDraft, shopifyHandle, type Draft, type VatBasis } from "@/core/stock";

export type DemoSupplier = { name: string; hostname: string; platform: "shopify" | "woocommerce" | "magento" | "amazon"; pricesBasis: VatBasis; freeThresholdCents: number | null; deliveryFeeCents: number | null; cutoff: string | null; note: string };

export const SUPPLIERS: DemoSupplier[] = [
  { name: "Clinic Supplies Co", hostname: "clinicsupplies.example", platform: "shopify", pricesBasis: "inc", freeThresholdCents: 8000, deliveryFeeCents: 695, cutoff: "13:00", note: "Next-day delivery on weekdays." },
  { name: "MedStock", hostname: "medstock.example", platform: "woocommerce", pricesBasis: "inc", freeThresholdCents: 10000, deliveryFeeCents: 895, cutoff: null, note: "" },
  { name: "Physio Wholesale", hostname: "physiowholesale.example", platform: "magento", pricesBasis: "ex", freeThresholdCents: null, deliveryFeeCents: 1200, cutoff: "15:00", note: "Prices shown ex VAT." },
];

/** The sample links the demo's hint offers: one per kind of page, each a product the shop doesn't have yet. */
export const SAMPLE_LINKS = [
  "https://clinicsupplies.example/products/hot-cold-gel-pack?variant=7101",
  "https://medstock.example/product/disposable-headrest-covers/",
  "https://physiowholesale.example/adjustable-dumbbell-set",
];

const SHOPIFY: Record<string, unknown> = {
  "hot-cold-gel-pack": {
    product: {
      title: "Reusable Hot & Cold Gel Pack",
      variants: [
        { id: 7101, title: "Small, pack of 10", price: "24.50", sku: "GP-S10" },
        { id: 7102, title: "Large, pack of 6", price: "29.90", sku: "GP-L6" },
      ],
      image: { src: "https://clinicsupplies.example/cdn/hotpack.svg" },
      images: [{ src: "https://clinicsupplies.example/cdn/hotpack.svg", variant_ids: [] }],
    },
  },
  "couch-roll-white": {
    product: {
      title: "Couch Roll 50cm, box of 9 rolls",
      variants: [{ id: 7201, title: "Default Title", price: "31.20", sku: "CR-9" }],
      image: { src: "https://clinicsupplies.example/cdn/couch-roll.svg" },
      images: [],
    },
  },
};

const page = (head: string) => `<!doctype html><html><head><meta charset="utf-8">${head}</head><body><main>A product page.</main></body></html>`;
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

const HTML: Record<string, string> = {
  "medstock.example/product/disposable-headrest-covers/": page(
    `<title>Disposable Headrest Covers – MedStock</title><meta property="og:title" content="Disposable Headrest Covers, pack of 100"><meta property="og:image" content="https://medstock.example/images/pillow.svg">` +
      ld({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebPage", name: "Disposable Headrest Covers" },
          {
            "@type": "Product",
            name: "Disposable Headrest Covers, pack of 100",
            sku: "HRC-100",
            image: ["https://medstock.example/images/pillow.svg"],
            description: "Soft non-woven covers for treatment couch headrests. 100 per pack.",
            offers: { "@type": "Offer", price: "18.40", priceCurrency: "EUR", priceSpecification: { "@type": "PriceSpecification", price: "18.40", priceCurrency: "EUR", valueAddedTaxIncluded: true } },
          },
        ],
      })
  ),
  "physiowholesale.example/adjustable-dumbbell-set": page(
    `<title>Adjustable Dumbbell Set | Physio Wholesale</title><meta property="og:title" content="Adjustable Dumbbell Set"><meta property="og:image" content="https://physiowholesale.example/media/box.svg">` +
      ld({
        "@context": "https://schema.org",
        "@type": "ProductGroup",
        name: "Adjustable Dumbbell Set",
        image: "https://physiowholesale.example/media/box.svg",
        hasVariant: [
          { "@type": "Product", name: "Adjustable Dumbbell Set", size: "2–10kg", sku: "ADS-10", offers: { "@type": "Offer", price: 64.5, priceCurrency: "EUR" } },
          { "@type": "Product", name: "Adjustable Dumbbell Set", size: "4–20kg", sku: "ADS-20", offers: { "@type": "Offer", price: 99.0, priceCurrency: "EUR" } },
        ],
      })
  ),
  // No product data at all: only the sharing tags, so the Open Graph reader fills what it can.
  "medstock.example/product/treatment-couch-cover/": page(
    `<title>Treatment Couch Cover</title><meta property="og:title" content="Fitted Treatment Couch Cover, teal"><meta property="og:image" content="https://medstock.example/images/cover.svg"><meta property="product:price:amount" content="42.00"><meta property="product:price:currency" content="EUR">`
  ),
};

/**
 * A made-up supplier picture's address → the picture the demo shows for it (public/stock: a render drawn for the demo,
 * never a supplier's photo; CREDITS.md).
 */
export const pictureFor = (imageUrl: string | null | undefined) => {
  const m = imageUrl?.match(/\/([a-z-]+)\.(?:svg|webp|jpe?g|png)$/);
  return m ? `/stock/${m[1]}.webp` : null;
};

export type ImportResult = { draft: Draft; supplier: { name: string; hostname: string } | null; preview: string | null; tried: string[]; simulated: true };

/** What "Read the page" gives for a pasted link, without leaving the browser. */
export function importLink(raw: string): ImportResult | { error: string } {
  const host = linkHost(raw);
  if (!host) return { error: "Paste the full link, starting https://." };
  const productUrl = raw.trim();
  const base = { productUrl, hostname: host };
  const sup = SUPPLIERS.find((s) => s.hostname === host);
  const supplier = sup ? { name: sup.name, hostname: sup.hostname } : null;
  const done = (draft: Draft, tried: string[]): ImportResult => {
    if (draft.vatBasis === "unknown" && sup && sup.pricesBasis !== "unknown") draft.vatBasis = sup.pricesBasis;
    return { draft, supplier, preview: pictureFor(draft.imageUrl), tried, simulated: true };
  };
  if (isAmazonHost(host)) return done(manualDraft(base, "Amazon links are link-only: no picture, and type the price and pack size in.", true), []);
  const u = new URL(productUrl);
  const handle = /\/products\//.test(u.pathname) ? shopifyHandle(productUrl) : null;
  if (handle && SHOPIFY[handle] && host === "clinicsupplies.example") {
    const variant = u.searchParams.get("variant");
    // The shop's .js answers first in production; the demo's shop only has the .json, as a rate-limited shop would.
    const d = fromShopifyJs(null, base, variant) ?? fromShopifyJson(SHOPIFY[handle], base, variant);
    if (d) return done(d, [`/products/${handle}.js`, `/products/${handle}.json`]);
  }
  const html = HTML[`${host}${u.pathname}`];
  if (html) {
    const d = fromJsonLd(html, base) ?? fromOpenGraph(html, base);
    if (d) return done(d, [u.pathname]);
  }
  return done(
    manualDraft(base, sup ? "That page isn't one of the demo's sample products. Type the details in, or try a sample link." : "In the demo only the sample supplier links can be read (nothing is fetched from the internet). Type the details in, or try a sample link."),
    []
  );
}
