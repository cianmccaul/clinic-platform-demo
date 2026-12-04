/**
 * Every text and background pair in the demo's palette passes WCAG 2.2 AA in both themes: 4.5:1 for text (1.4.3) and
 * 3:1 for borders, icons and other graphics people need to see (1.4.11). Read from the tokens themselves, like
 * tests/core/stock-contrast.test.ts does for the stock shop:
 * - app/tokens.css: the patient pages (and the tone pairs the dashboard uses), :root and :root[data-theme="dark"];
 * - app/dashboard/hq.css: the dashboard's RGB triplets, .hq and [data-theme="dark"] .hq;
 * - app/demo.css: the demo bar, dark in both themes.
 * Dark mode is chosen in one place (<html data-theme>, components/ThemeSwitch.tsx), so it's checked here as well.
 */
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { THEME_KEY, THEME_SCRIPT } from "@/components/ThemeSwitch";

const read = (path: string) => readFileSync(join(import.meta.dirname, "../..", path), "utf8");
const TOKENS = read("app/tokens.css");
const HQ = read("app/dashboard/hq.css");
const DEMO = read("app/demo.css");

/** The custom properties in the block that starts with `selector`: #rrggbb, or an "R G B" triplet turned into #rrggbb. */
function block(css: string, selector: string, prefix: string): Record<string, string> {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `${selector} is in the file`);
  const body = css.slice(at + selector.length).split("}")[0];
  const out: Record<string, string> = {};
  for (const m of body.matchAll(new RegExp(`--${prefix}([a-z0-9-]+):\\s*([^;]+);`, "gi"))) {
    const v = m[2].trim();
    const triplet = v.match(/^(\d{1,3}) (\d{1,3}) (\d{1,3})$/);
    if (/^#[0-9a-f]{6}$/i.test(v)) out[m[1]] = v.toLowerCase();
    else if (triplet) out[m[1]] = "#" + triplet.slice(1).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  }
  return out;
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Check pairs: [foreground, background, minimum]. Every failure is listed at once, with its ratio. */
function check(t: Record<string, string>, pairs: [string, string, number][], where: string) {
  const bad: string[] = [];
  for (const [fg, bg, min] of pairs) {
    assert.ok(t[fg] && t[bg], `${where}: ${fg} and ${bg} are defined as #rrggbb or "R G B"`);
    const c = contrast(t[fg], t[bg]);
    if (c < min) bad.push(`${fg} on ${bg} is ${c.toFixed(2)}:1 (needs ${min}:1)`);
  }
  assert.deepEqual(bad, [], `${where}:\n  ${bad.join("\n  ")}`);
}

const TEXT = 4.5;
const GRAPHIC = 3;
const TONES = ["ocean", "green", "violet", "amber", "coral", "rose", "teal", "indigo", "slate"];
const THEMES = [
  ["light", ":root {", ".hq,\n.hq-signin {"],
  ["dark", ':root[data-theme="dark"] {', '[data-theme="dark"] .hq,\n[data-theme="dark"] .hq-signin {'],
] as const;

describe("the palette passes WCAG AA in both themes", () => {
  for (const [theme, rootSel, hqSel] of THEMES) {
    test(`patient pages (app/tokens.css), ${theme}`, () => {
      const t = block(TOKENS, rootSel, "color-");
      const grounds = ["surface", "canvas", "surface-alt"];
      check(
        t,
        [
          ...["ink", "text", "text-muted", "primary"].flatMap((fg) => grounds.map((bg) => [fg, bg, TEXT] as [string, string, number])),
          ["primary", "primary-tint", TEXT],
          ["primary-hover", "surface", TEXT],
          ["ink", "primary-tint", TEXT],
          ["text", "primary-tint", TEXT],
          ["on-primary", "primary", TEXT],
          ["accent-text", "surface", TEXT],
          ["accent-text", "accent-tint", TEXT],
          ...["error", "success", "warning", "info"].flatMap((s) => [
            [s, "surface", TEXT] as [string, string, number],
            [s, `${s}-tint`, TEXT] as [string, string, number],
            ["ink", `${s}-tint`, TEXT] as [string, string, number],
          ]),
          ["on-tooltip", "tooltip", TEXT],
          // Graphics: input borders, the coral highlight, focus rings (primary, checked above as text).
          ["border", "surface", GRAPHIC],
          ["border", "canvas", GRAPHIC],
          ["accent", "surface", GRAPHIC],
          ["accent", "canvas", GRAPHIC],
        ],
        `tokens.css ${theme}`,
      );
    });

    test(`tone chips: sidebar groups, KPI cards, quick links (app/tokens.css), ${theme}`, () => {
      const t = { ...block(TOKENS, rootSel, "tone-"), ...block(TOKENS, rootSel, "color-") };
      check(
        t,
        TONES.flatMap((n) => [
          [`${n}-fg`, `${n}-bg`, TEXT] as [string, string, number],
          [`${n}-fg`, "surface", TEXT] as [string, string, number],
          // The chip itself must stand apart from the card a little; its icon carries the meaning (3:1 to the chip).
        ]),
        `tones ${theme}`,
      );
    });

    test(`dashboard (app/dashboard/hq.css), ${theme}`, () => {
      const t = block(HQ, hqSel, "hq-");
      const grounds = ["bg", "surface", "subtle", "nav", "accent-tint"];
      check(
        t,
        [
          ...["ink", "muted"].flatMap((fg) => grounds.map((bg) => [fg, bg, TEXT] as [string, string, number])),
          ...["bg", "surface", "subtle", "accent-tint"].map((bg) => ["accent", bg, TEXT] as [string, string, number]),
          ["on-accent", "accent", TEXT],
          ...["good", "amber", "red", "info", "coral"].flatMap((s) => [
            [`${s}-text`, `${s}-tint`, TEXT] as [string, string, number],
            [`${s}-text`, "surface", TEXT] as [string, string, number],
            [s, "surface", GRAPHIC] as [string, string, number],
          ]),
          ["field", "surface", GRAPHIC],
          ["brand", "nav", GRAPHIC],
          ["coral", "nav", GRAPHIC],
          ["coral", "accent-tint", GRAPHIC],
        ],
        `hq.css ${theme}`,
      );
    });

    test(`the dashboard and the patient pages share one palette, ${theme}`, () => {
      const root = block(TOKENS, rootSel, "color-");
      const hq = block(HQ, hqSel, "hq-");
      const same: [string, string][] = [
        ["primary", "accent"],
        ["primary-tint", "accent-tint"],
        ["on-primary", "on-accent"],
        ["ink", "ink"],
        ["text-muted", "muted"],
        ["canvas", "bg"],
        ["surface", "surface"],
        ["accent", "coral"],
        ["accent-text", "coral-text"],
        ["accent-tint", "coral-tint"],
        ["success", "good-text"],
        ["success-tint", "good-tint"],
        ["warning", "amber-text"],
        ["warning-tint", "amber-tint"],
        ["error", "red-text"],
        ["error-tint", "red-tint"],
        ["info", "info-text"],
        ["info-tint", "info-tint"],
      ];
      for (const [r, h] of same) assert.equal(hq[h], root[r], `--hq-${h} matches --color-${r}`);
    });
  }

  test("dark mode sets every colour the light theme sets", () => {
    const light = Object.keys({ ...block(TOKENS, ":root {", "color-"), ...block(TOKENS, ":root {", "tone-") });
    const dark = { ...block(TOKENS, ':root[data-theme="dark"] {', "color-"), ...block(TOKENS, ':root[data-theme="dark"] {', "tone-") };
    assert.deepEqual(light.filter((k) => !(k in dark)), []);
    const hqLight = Object.keys(block(HQ, THEMES[0][2], "hq-"));
    const hqDark = block(HQ, THEMES[1][2], "hq-");
    assert.deepEqual(hqLight.filter((k) => !(k in hqDark)), []);
  });

  test("the demo bar (app/demo.css): dark in both themes, the new primary for what's pressed", () => {
    const t = block(DEMO, ":root {", "demo-bar-");
    check(
      t,
      [
        ["text", "bg", TEXT],
        ["soft", "bg", TEXT],
        ["on-accent", "accent", TEXT],
        ["accent", "bg", GRAPHIC],
      ],
      "demo bar",
    );
    // The bar stays dark: its background is well below mid-grey.
    assert.ok(lum(t.bg) < 0.05, "the bar is dark");
  });
});

describe("one place decides light or dark", () => {
  test("no stylesheet asks the device itself: Auto is resolved to data-theme before the page paints", () => {
    for (const [name, css] of [["tokens.css", TOKENS], ["hq.css", HQ], ["demo.css", DEMO], ["globals.css", read("app/globals.css")], ["stock.css", read("app/dashboard/stock/stock.css")]]) {
      assert.ok(!css.includes("prefers-color-scheme"), `${name} doesn't use prefers-color-scheme`);
    }
    assert.ok(THEME_SCRIPT.includes(`"${THEME_KEY}"`), "the pre-paint script reads the same key the switch writes");
    assert.ok(THEME_SCRIPT.includes("prefers-color-scheme: dark"), "Auto follows the device");
    assert.ok(read("app/layout.tsx").includes("THEME_SCRIPT"), "the root layout runs it in <head>");
  });
});
