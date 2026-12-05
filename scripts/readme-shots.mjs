/**
 * Captures the README's pictures (docs/*.png) from the running DEMO, never from a real clinic's system.
 *
 *   npm run dev            # or a production build: npm run build && npm start
 *   npm run readme-shots
 *
 * A fresh visitor each time (their own freshly seeded clinic), at 2x. Desktop pictures are 1440x900, phone ones 390x844.
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.env.DEMO_URL ?? "http://localhost:3000";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "docs");
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const STOCK_ON = { "stock-shop": { state: "on" }, "weekly-numbers": { state: "trying" }, "weekly-numbers-therapists": { state: "trying" } };
const browser = await chromium.launch();
let failed = 0;

async function shot(file, { role = "owner", viewport = DESKTOP, theme = "light", features = null, path, ready, act, hideHint = false, full = false }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: "reduce", colorScheme: theme === "dark" ? "dark" : "light" });
  const cookies = [{ name: "northbank-demo-role", value: role, url: BASE }];
  if (features) cookies.push({ name: "northbank-demo-features", value: encodeURIComponent(JSON.stringify(features)), url: BASE });
  await context.addCookies(cookies);
  await context.addInitScript(({ theme, hideHint }) => {
    if (theme === "dark") localStorage.setItem("northbank-hq-theme", "dark");
    if (hideHint) document.addEventListener("DOMContentLoaded", () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: ".demo-hint { display: none !important; }" })));
  }, { theme, hideHint });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    if (ready) await page.locator(ready).first().waitFor();
    if (act) await act(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, file), fullPage: full });
    console.log(`  docs/${file}`);
  } catch (err) {
    failed++;
    console.log(`  docs/${file} FAILED: ${String(err.message).split("\n")[0]}`);
  }
  await context.close();
}

await shot("screenshot.png", { path: "/dashboard", ready: ".hq-stat" });
await shot("front-desk.png", { role: "admin", path: "/dashboard", ready: ".hq-needs-count" });
await shot("therapist-home.png", { role: "therapist", path: "/dashboard", ready: 'section[aria-labelledby="hq-quick"]' });
await shot("call-messages.png", { role: "admin", path: "/dashboard/messages", ready: ".cm-card", hideHint: true });
await shot("dark-mode.png", { path: "/dashboard/kpis", theme: "dark", ready: "main .panel", hideHint: true });
await shot("phone-menu.png", { viewport: PHONE, path: "/dashboard", ready: ".hq-burger", act: (p) => p.locator(".hq-burger").click() });
await shot("guide.png", { path: "/dashboard/help/viewing-as", ready: "main img", hideHint: true });
await shot("whats-new.png", { path: "/dashboard/whats-new", ready: "article.hq-feature img" });
await shot("rent-statements.png", { path: "/dashboard/rent", ready: "table", hideHint: true });
await shot("rent-send.png", {
  path: "/dashboard/rent",
  ready: "table",
  hideHint: true,
  act: async (p) => {
    await p.locator("tr").filter({ hasText: "Tom Hayes" }).getByRole("button", { name: "Send" }).click();
    await p.locator("dialog[open]").getByRole("button", { name: "Send" }).click();
    await p.locator("dialog[open]").getByRole("button", { name: "Send anyway" }).click();
    await p.getByText("Tom Hayes_", { exact: false }).first().waitFor();
  },
});
await shot("weekly-numbers.png", { path: "/dashboard/weekly", ready: "#gt-clinic", hideHint: true });
await shot("weekly-therapists.png", { path: "/dashboard/weekly/therapists", ready: "#gt-ther", hideHint: true });
await shot("stock-shop.png", { path: "/dashboard/stock", ready: ".stock-card img", features: STOCK_ON, hideHint: true });
await shot("stock-shop-phone.png", { role: "therapist", viewport: PHONE, path: "/dashboard/stock", ready: ".stock-card img", features: STOCK_ON, hideHint: true });
await shot("reception-tv.png", { path: "/dashboard/tv", ready: ".tvr-head" });
// The TV itself, from the screen's own link, after Start display (the welcome slide, with the clock and weather).
await shot("reception-tv-screen.png", {
  viewport: { width: 1440, height: 810 },
  path: "/dashboard/tv",
  ready: ".tvr-head",
  act: async (p) => {
    const href = await p.locator("a.btn", { hasText: "Open the TV" }).getAttribute("href");
    await p.goto(`${BASE}${href}`);
    await p.getByRole("button", { name: "Start display" }).click();
    await p.locator(".tv-slide.on").waitFor();
    await p.waitForTimeout(1500);
  },
});
await shot("notification.png", {
  path: "/manage",
  act: async (p) => {
    await p.locator("#manage-email").fill("jack.murphy@example.com");
    await p.getByRole("button", { name: "Send code" }).click();
    await p.locator(".demo-notify-main").waitFor();
  },
});
await shot("free-booking.png", {
  viewport: PHONE,
  path: "/",
  hideHint: true,
  act: async (p) => {
    const btn = (n) => p.getByRole("button", { name: n });
    await btn(/Massage/).first().click();
    await btn(/^Return Patient/).click();
    await p.locator("main button").filter({ hasText: /^60\s*mins/ }).first().click();
    await p.locator("button.option").filter({ hasText: /Lucy/ }).first().click();
    await p.locator("button.slot").first().click();
    await btn(/^Continue/).first().click();
    await btn("Use my details on file").click();
    await p.locator("#returning-email").fill("maeve.lynch@example.com");
    await p.locator("#returning-email").press("Enter");
    await p.locator(".demo-notify-main").click();
    await p.locator('input[autocomplete="one-time-code"]').press("Enter");
    await p.locator(".notice.is-success").first().waitFor();
    await btn(/^Continue/).last().click();
    await p.locator(".amount-due").first().waitFor();
    await p.locator(".amount-due").first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120));
  },
});

await browser.close();
if (failed) process.exitCode = 1;
