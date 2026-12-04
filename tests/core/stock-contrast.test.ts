/**
 * Production's test. The stock shop's text is at least 4.5:1 against its background (WCAG 1.4.3), read from the tokens in
 * app/dashboard/stock/stock.css: the light set (the first .stock block) and the dark set ([data-theme="dark"] .stock).
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dirname, "../../app/dashboard/stock/stock.css"), "utf8");
const block = (selector: string) => {
  const body = css.slice(css.indexOf(selector)).split("}")[0];
  return Object.fromEntries([...body.matchAll(/--stock-([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const PAIRS: [string, string][] = [
  ["ink", "surface"],
  ["ink", "bg"],
  ["muted", "surface"],
  ["muted", "bg"],
  ["on-brand", "brand"],
  ["brand", "surface"],
  ["ok-text", "ok-bg"],
  ["soon-text", "soon-bg"],
  ["now-text", "now-bg"],
  ["unknown-text", "unknown-bg"],
  ["ordered-text", "ordered-bg"],
  ["unknown-text", "surface"],
];

for (const [name, selector] of [["light", ".stock {"], ["dark", '[data-theme="dark"] .stock {']] as const) {
  test(`REQ-STOCK-150 ${name} mode: every stock text pair is at least 4.5:1`, () => {
    const t = block(selector);
    for (const [fg, bg] of PAIRS) {
      assert.ok(t[fg] && t[bg], `${name}: --stock-${fg} and --stock-${bg} defined`);
      const c = contrast(t[fg], t[bg]);
      assert.ok(c >= 4.5, `${name}: ${fg} on ${bg} is ${c.toFixed(2)}:1`);
    }
  });
}

test("REQ-STOCK-151 the fixed colours: toast text, the photo placeholder and the chip icons' marks", () => {
  assert.ok(contrast("#ffffff", "#0f2235") >= 4.5, "toast");
  for (const [name, selector] of [["light", ".stock {"], ["dark", '[data-theme="dark"] .stock {']] as const) {
    const t = block(selector);
    assert.ok(contrast("#56657a", t["photo-bg"]) >= 4.5, `${name}: No photo on the picture tile`);
    // The tick and the ! are drawn in the surface colour on the chip's own colour (a graphic: 3:1).
    assert.ok(contrast(t.surface, t["now-icon"]) >= 3, `${name}: the ! on the Order now diamond`);
    assert.ok(contrast(t.surface, t["ok-text"]) >= 3, `${name}: the tick on the OK circle`);
  }
});
