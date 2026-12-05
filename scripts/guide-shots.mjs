/**
 * Captures every help-centre screenshot from the running DEMO (never from a
 * real clinic's system) and records where the numbered callouts go.
 *
 *   npm run dev            # in one terminal
 *   npm run guide-shots    # in another (needs Playwright with Chromium)
 *
 * Each picture is the demo's own page with the demo bar, sidebar and hint
 * card hidden (the role switcher's picture keeps the bar). Staff pictures are
 * taken signed in as each demo role in turn (demo/roles.ts), in light mode.
 * Writes public/guide-img/<id>.png and core/guides/shots.ts.
 * The callouts are drawn over the pictures by components/guides/GuideView.tsx
 * from the positions saved here, so they stay sharp at any size.
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.DEMO_URL ?? "http://localhost:3000";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "guide-img");
const SIZES = { phone: { width: 390, height: 760 }, desktop: { width: 1040, height: 700 } };
const HIDE_HINT = ".demo-hint, .demo-sidebar, .demo-notify-region:empty { display: none !important; } body { padding-left: 0 !important; } .site-header { position: static !important; }";
const HIDE = `.demo-bar { display: none !important; } ${HIDE_HINT}`;
const ROLE_COOKIE = "northbank-demo-role";
const FEATURES_COOKIE = "northbank-demo-features";
const STOCK_ON = { "stock-shop": { state: "on" }, "weekly-numbers": { state: "trying" }, "weekly-numbers-therapists": { state: "trying" } };
const STORE = "northbank-demo:v6";
const JACK = "jack.murphy@example.com";
const MAEVE = "maeve.lynch@example.com";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const shots = {};
const problems = [];

/**
 * A fresh visitor (their own freshly seeded clinic) at phone or desktop size, in light mode.
 * `role`: who the dashboard is signed in as ("Viewing as"); `bar`: keep the demo bar in the picture.
 */
async function visit(device, run, { role = "owner", bar = false, features = null } = {}) {
  const context = await browser.newContext({ viewport: SIZES[device], deviceScaleFactor: 2, reducedMotion: "reduce", colorScheme: "light" });
  await context.addCookies([{ name: ROLE_COOKIE, value: role, url: BASE }]);
  // The new features' switches (demo/features.ts): left out, the demo's defaults (Stock shop and Weekly numbers on Trying).
  if (features) await context.addCookies([{ name: FEATURES_COOKIE, value: encodeURIComponent(JSON.stringify(features)), url: BASE }]);
  await context.addInitScript((css) => {
    const add = () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add);
  }, bar ? HIDE_HINT : HIDE);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  try {
    await run(page, async (id, marks, opts = {}) => capture(page, device, id, marks, opts));
  } catch (err) {
    problems.push(`${device} flow stopped at ${page.url()}: ${String(err.message).split("\n").slice(0, 3).join(" ")}`);
  }
  await context.close();
}

/** Screenshot what's on screen, and save where each marked control is (as fractions of the picture). */
async function capture(page, device, id, marks, { top, bottom } = {}) {
  const anchor = top ?? marks[0]?.[0];
  if (bottom) {
    // Sit this control just above the bottom edge (the Pay button under a long summary).
    await bottom.first().evaluate((el) => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight + 28)));
  } else if (anchor) {
    await anchor.first().evaluate((el, toTop) => {
      const y = el.getBoundingClientRect().top + window.scrollY;
      // The dashboard's top bar stays put over the page: keep the control below it.
      const bar = document.querySelector(".hq-topbar")?.getBoundingClientRect().height ?? 0;
      window.scrollTo(0, Math.max(0, y - bar - (toTop ? 16 : 110)));
    }, !!top);
  } else await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  const { width, height } = page.viewportSize();
  const saved = [];
  for (const [locator, label, optional] of marks) {
    const box = await locator.first().boundingBox().catch(() => null);
    if (!box || box.y < 0 || box.y + box.height > height || box.x < 0 || box.x + box.width > width + 1) {
      if (!optional) problems.push(`${id}: "${label}" isn't fully on screen, so it has no callout`);
      continue;
    }
    const r = (n) => Math.round(n * 10_000) / 10_000;
    saved.push({ x: r(box.x / width), y: r(box.y / height), w: r(box.width / width), h: r(box.height / height), label });
  }
  await page.screenshot({ path: join(OUT, `${id}.png`) });
  shots[id] = { file: `${id}.png`, width: width * 2, height: height * 2, device, public: true, marks: saved };
  console.log(`  ${id} (${saved.length} callouts)`);
}

const button = (page, name) => page.getByRole("button", { name });

/** Steps 1 to 3 of a booking: Physiotherapy, General Physio, Return Patient, Standard appointment, a therapist and a time. */
async function chooseTime(page, snap) {
  await page.goto(`${BASE}/`);
  await button(page, /^Physiotherapy/).first().click();
  await button(page, /^General Physio/).click();
  await button(page, /^Return Patient/).click();
  if (snap) {
    await snap("book-treatment", [
      [button(page, /^General Physio/), "Tap the kind of care you need"],
      [button(page, /^Return Patient/), "Say whether you've been before"],
      [button(page, /^Standard appointment/), "Choose the appointment"],
    ], { top: page.locator("h1") });
  }
  await button(page, /^Standard appointment/).click();
  const therapist = page.locator("button.option").filter({ hasText: /Chartered Physiotherapist/ }).first();
  await therapist.waitFor();
  if (snap) await snap("book-practitioner", [[therapist, "Pick a practitioner: each shows their next free time"]], { top: page.locator("h1") });
  await therapist.click();
  await page.locator("button.slot").first().waitFor();
  await page.locator("button.slot").first().click();
  if (snap) await snap("book-time", [[page.locator('button.slot[aria-pressed="true"]'), "Choose a time"], [button(page, /^Continue/), "Continue"]]);
  await button(page, /^Continue/).first().click();
}

/** Step 4 as a returning patient: the emailed code instead of the form. */
async function detailsOnFile(page, email, snap) {
  await button(page, "Use my details on file").click();
  await page.locator("#returning-email").fill(email);
  await page.locator("#returning-email").press("Enter");
  await page.locator(".demo-notify-main").click();
  await page.locator('input[autocomplete="one-time-code"]').press("Enter");
  await page.locator(".notice.is-success").first().waitFor();
  if (snap) await snap("book-details-found", [[page.locator(".notice.is-success").first(), "Your details are already on file"], [button(page, /^Continue/).last(), "Continue to pay"]], { top: page.locator("h1") });
  await button(page, /^Continue/).last().click();
  await page.locator('input[type="checkbox"]').first().waitFor();
}

async function tickBoxes(page) {
  for (const box of await page.locator('main input[type="checkbox"]').all()) if (!(await box.isChecked())) await box.check().catch(() => {});
}

console.log("Patient guides (phone)");

await visit("phone", async (page, snap) => {
  await chooseTime(page, snap);
  await snap("book-details", [[button(page, "Use my details on file"), "Been before? Skip the form with an emailed code"]], { top: page.locator("h1") });
  await detailsOnFile(page, MAEVE, snap);
  await tickBoxes(page);
  await snap("book-pay", [[page.locator("summary", { hasText: "Have a gift voucher" }), "Gift voucher? Type its code here"], [page.locator('main input[type="checkbox"]').first().locator("xpath=ancestor::label[1]"), "Agree to the cancellation policy", true], [button(page, /^Pay/), "Pay to confirm", true]]);
  await button(page, /^Pay/).click();
  await page.waitForURL(/demo-checkout/);
  await button(page, /^Pay/).waitFor();
  await snap("checkout-problems", [[page.locator("fieldset.radio-list"), "Demo only: choose what goes wrong"], [button(page, /^Pay/), "Pay"]]);
  await button(page, /^Pay/).click();
  await page.waitForURL(/confirmed/);
  await page.locator("h1").waitFor();
  await page.waitForTimeout(1200);
  await snap("book-confirmed", [[page.locator("h1"), "You're booked: an email follows"]], { top: page.locator("h1") });
});

await visit("phone", async (page, snap) => {
  await page.goto(`${BASE}/manage`);
  await page.locator("#manage-email").fill(JACK);
  await snap("manage-email", [[page.locator("#manage-email"), "The email you booked with"], [button(page, "Send code"), "Send the code"]], { top: page.locator("h1") });
  await button(page, "Send code").click();
  await page.locator(".demo-notify").waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snap("manage-code", [
    [page.locator(".demo-notify"), "The 6-digit code arrives (shown as a notification in this demo)"],
    [page.locator('input[autocomplete="one-time-code"]'), "Type it here"],
    [page.locator("main button.btn-primary").first(), "Continue"],
  ], { top: page.locator("body") });
  await page.locator(".demo-notify-main").click();
  await page.locator('input[autocomplete="one-time-code"]').press("Enter");
  await page.locator("#past-payments").waitFor();
  // The first booking can be inside 24 hours (no buttons), so start from the first one that can still be moved.
  const movable = button(page, "Change time").first().locator("xpath=ancestor::*[.//button[normalize-space()='Cancel booking']][1]");
  await snap("manage-bookings", [[movable.getByRole("button", { name: "Change time" }), "Move it to another time"], [movable.getByRole("button", { name: "Cancel booking" }), "Or cancel it"]], { top: movable });
  await snap("manage-payments", [[page.locator(".payment-row").first(), "Each payment: what, when and which card"], [page.locator(".payment-row .badge").first(), "Refunds are marked"]], { top: page.locator("#past-payments") });
});

await visit("phone", async (page, snap) => {
  await page.goto(`${BASE}/vouchers`);
  await page.locator("#v-send-me").waitFor();
  await page.getByText("€50", { exact: true }).first().click();
  await snap("voucher-amount", [[page.getByText("€50", { exact: true }).first(), "Choose an amount"], [page.locator("#v-send-me"), "Email it to you, or straight to them"]]);
  await page.locator("#v-send-me").check();
  await page.locator("#v-bname").fill("Orla Brennan");
  await page.locator("#v-bemail").fill("orla@example.com");
  await snap("voucher-pay", [[page.locator("#v-bemail"), "Where the voucher is emailed"], [page.locator('main button[type="submit"]'), "Pay by card"]]);
  await page.locator('main button[type="submit"]').click();
  await page.waitForURL(/demo-checkout/);
  await button(page, /^Pay/).click();
  await page.waitForURL(/thanks/);
  const code = await page.evaluate(() => JSON.parse(localStorage.getItem("northbank-demo:v6")).vouchers.at(-1).code);
  await page.goto(`${BASE}/vouchers/balance`);
  await page.locator("#b-code").fill(code);
  await button(page, "Check").last().click();
  await page.locator(".notice.is-success").waitFor();
  await snap("voucher-balance", [[page.locator("#b-code"), "The code from the voucher"], [page.locator(".notice.is-success"), "What's left, and until when"]], { top: page.locator("h1") });
  // Use it when booking: Jack has a saved card, so the voucher comes off first and the card pays the rest.
  await chooseTime(page);
  await detailsOnFile(page, JACK);
  await page.locator("summary", { hasText: "Have a gift voucher" }).click();
  await page.locator("#voucher-code").fill(code);
  await button(page, "Apply").click();
  await page.locator(".voucher-applied").waitFor();
  await snap("voucher-use", [[page.locator(".voucher-applied"), "The voucher's part comes off the fee"], [button(page, /^Pay/), "The card pays only the rest", true]]);
});

console.log("Staff guides (desktop)");

await visit("desktop", async (page, snap) => {
  // Overview, a little taller so the whole sidebar is in the picture. (Needs you is in the Front desk picture.)
  await page.setViewportSize({ width: SIZES.desktop.width, height: 1080 });
  await page.goto(`${BASE}/dashboard`);
  await page.locator(".hq-stat").first().waitFor();
  await snap("dashboard-home", [
    [page.locator(".hq-nav-group").nth(1), "Your pages, grouped: Today, Payments, Performance, Team"],
    [page.locator(".hq-stat").first(), "Last week, against the usual range"],
    [page.locator(".hq-usermenu summary"), "Your sign-in, guides and signing out"],
  ], { top: page.locator("body") });
  await page.setViewportSize(SIZES.desktop);

  await page.goto(`${BASE}/dashboard/messages`);
  const firstMsg = page.locator(".cm-card").first();
  await firstMsg.waitFor();
  await snap("messages", [
    [page.locator('[role="tablist"]'), "Open and Done"],
    [firstMsg.locator("input"), "A short note, if it helps"],
    [firstMsg.getByRole("button", { name: /^Done/ }), "Done when you've dealt with it"],
  ], { top: page.locator('[role="tablist"]') });

  await page.goto(`${BASE}/dashboard/appointments`);
  await page.locator("#appt-q").fill("Murphy");
  await page.locator("#appt-q").press("Enter");
  const result = page.locator("button.option").filter({ hasText: "Jack Murphy" }).first();
  await result.waitFor();
  await snap("lookup-search", [[page.locator("#appt-q"), "Surname, full name or date of birth"], [result, "Pick the patient"]], { top: page.locator("#find-h") });
  await result.click();
  await button(page, "Move").first().waitFor();
  await snap("lookup-appointments", [[button(page, "Move").first(), "Move it to another time"], [button(page, "Cancel").first(), "Cancel it, under the 24-hour rule"], [page.getByRole("link", { name: "Book a new appointment" }), "Or book them in again"]], { top: page.locator("#pt-h") });

  await page.goto(`${BASE}/dashboard/bookings`);
  await button(page, "Charge an extra…").first().waitFor();
  await snap("bookings-day", [[page.locator("#admin-date"), "Pick a day"], [page.locator("#admin-email"), "Or search by the patient's email"], [button(page, "Pause online booking"), "Stop new online bookings in an emergency"]], { top: page.locator("h1") });
  // Later in the day today's bookings have all happened (no Cancel & refund), so look ahead a day at a time.
  const first = page.locator("section.panel, .panel").filter({ has: button(page, "Charge an extra…") }).filter({ has: button(page, "Cancel & refund") }).first();
  for (let d = 1; d <= 4 && !(await first.count()); d++) {
    await page.locator("#admin-date").fill(new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10));
    await page.waitForTimeout(900);
  }
  await snap("bookings-actions", [[first.getByRole("button", { name: "Refund or waive…" }), "Refund, or waive a fee"], [first.getByRole("button", { name: "Charge an extra…" }), "Charge an extra the patient agreed to"], [first.getByRole("button", { name: "Cancel & refund" }), "Cancel and refund in full"]], { top: first });

  await page.goto(`${BASE}/dashboard/waitlist`);
  await button(page, "Look for times now").waitFor();
  await snap("waitlist-board", [[button(page, "Look for times now"), "Offer any free times that fit"], [button(page, "Add a patient"), "Add someone who rang"], [button(page, "Offer a time…").first(), "Offer one patient a time by hand"]], { top: page.locator("h1") });

  await page.goto(`${BASE}/dashboard/vouchers`);
  const row = page.locator("table button.link-button").first();
  await row.waitFor();
  await row.click();
  await button(page, "Use for a treatment").waitFor();
  await snap("vouchers-desk", [[page.locator("#v-code"), "Look the code up"], [button(page, "Use for a treatment"), "Take the treatment off the voucher"]], { top: page.locator("h1") });

  await page.goto(`${BASE}/dashboard/kpis`);
  await page.locator("main table, main .kpi-card, main .panel").first().waitFor();
  await page.waitForTimeout(800);
  await snap("kpis", [], { top: page.locator("h1") });
});

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/book`);
  await page.locator("#patient-lookup").fill("Maeve Lynch");
  const found = page.locator("main button").filter({ hasText: "Maeve Lynch" }).first();
  await found.waitFor();
  await snap("phone-lookup", [[page.locator("#patient-lookup"), "Look the caller up first"], [found, "Their details are filled in for you"]]);
  await found.click();
  await button(page, /^Physiotherapy/).first().click();
  await button(page, /^General Physio/).click();
  await button(page, /^Return Patient/).click();
  await button(page, /^Standard appointment/).click();
  await page.locator("button.option").filter({ hasText: /Chartered Physiotherapist/ }).first().click();
  await page.locator("button.slot").first().click();
  await button(page, /^Continue/).first().click();
  await page.getByRole("heading", { name: /details/i }).first().waitFor();
  await page.waitForTimeout(600);
  await snap("phone-details", [[button(page, /^Continue/).last(), "Check the details with the caller, then continue"]], { bottom: button(page, /^Continue/).last() });
  await button(page, /^Continue/).last().click();
  const text = page.locator("label.radio").filter({ hasText: /text/i }).first();
  await text.waitFor();
  await text.locator("input").check();
  await snap("phone-pay", [[text, "Send the payment link by text, or by email"], [page.locator("main button.btn-primary").last(), "Send it: the time is held for two hours"]], { top: page.locator("h1") });
});

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard`);
  await page.locator('.demo-role-option[aria-pressed="true"]').waitFor();
  await snap("role-switch", [[page.locator(".demo-role"), "Choose who you are"], [page.locator(".hq-nav-group").nth(1), "Reception's sidebar: no owner pages"]], { top: page.locator("body") });
  const needs = page.locator('section[aria-labelledby="hq-needs"]');
  await needs.locator(".hq-needs-count").first().filter({ hasNotText: "…" }).waitFor();
  await page.addStyleTag({ content: ".demo-bar { display: none !important; }" });
  await page.evaluate(() => document.documentElement.style.setProperty("--demo-bar-h", "0px"));
  await snap("front-desk", [[needs, "What needs doing"], [page.locator('section[aria-labelledby="hq-quick"]'), "The pages used most"]], { top: page.locator("body") });
}, { role: "admin", bar: true });

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard`);
  const own = page.locator('section[aria-labelledby="hq-quick"]');
  await own.waitFor();
  await snap("therapist-home", [[own, "Your own pages"], [page.locator(".hq-nav"), "A short sidebar: only what a therapist does"]], { top: page.locator("body") });
}, { role: "therapist" });

await visit("phone", async (page, snap) => {
  // The seeded patient whose time went while she paid: her payment was kept.
  await page.goto(`${BASE}/`);
  // The demo saves itself after the first change, so make one, then read the link she was emailed.
  await page.evaluate(() => fetch("/api/manage/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "nobody@example.com" }) }));
  await page.waitForFunction((k) => !!localStorage.getItem(k), STORE);
  const token = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").rebooks?.[0]?.token, STORE);
  if (!token) return problems.push("rebook: no seeded rebook to photograph");
  await page.goto(`${BASE}/rebook/${token}`);
  await page.locator("button.slot").first().waitFor();
  await snap("rebook", [[page.locator("button.slot").first(), "Pick another time: no need to pay again"]], { top: page.locator("h1") });
});

console.log("December: rent statements, weekly numbers, What's new, clock in (desktop, owner)");

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/whats-new`);
  // The Stock shop's card (the guide's words describe it), wherever it is in the list.
  const card = page.locator("article.hq-feature").filter({ has: page.getByRole("heading", { name: "Stock shop", exact: true }) }).first();
  await card.waitFor();
  await snap("whats-new", [[card.locator("fieldset.hq-switch"), "Off, Trying (owners only) or On (everyone it's for)"]], { top: card });

  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto(`${BASE}/dashboard/rent`);
  const tom = page.locator("tr").filter({ hasText: "Tom Hayes" });
  await tom.waitFor();
  await snap("rent-list", [[tom.locator(".badge.is-warn").first(), "Visits not invoiced yet: the rent would come out low"], [tom.getByRole("button", { name: "Send" }), "Send this therapist's statement"]], { top: page.locator("tr").filter({ hasText: "Lucy Chen" }) });
  await page.locator("tr").filter({ hasText: "Lucy Chen" }).getByRole("button", { name: "Edit" }).click();
  const panel = page.locator("section.tstmt");
  await panel.waitFor();
  await snap("rent-edit", [[panel.locator('input[id^="adjustment-l-"]').first(), "A credit or extra charge, with what it's for"], [panel.getByRole("button", { name: "Save statement" }), "Save it"]], { top: panel.locator("h3").first() });
  await tom.getByRole("button", { name: "Send" }).click();
  const dialog = page.locator("dialog.confirm-dialog[open]");
  await dialog.waitFor();
  await snap("rent-confirm", [[dialog.getByRole("button", { name: "Send" }), "Check who it goes to, then send"]], { top: page.locator("body") });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.setViewportSize(SIZES.desktop);

  await page.goto(`${BASE}/dashboard/weekly`);
  const table = page.locator("#gt-clinic");
  await table.waitFor();
  const red = page.locator("tbody tr").filter({ has: page.locator(".badge.is-bad") }).nth(2);
  await snap("weekly-clinic", [[page.locator(".kpi-periods"), "Weeks, months or quarters"], [red.locator("th"), "A red week: below the baseline"]], { top: page.locator(".tstats-bar") });
  await page.locator("tbody tr").nth(1).locator("th button").click();
  const tiles = page.locator("#gt-period");
  await tiles.waitFor();
  await page.setViewportSize({ width: SIZES.desktop.width, height: 1000 });
  await snap("weekly-week", [[page.locator(".kpi-tiles"), "Against the gold standards"], [button(page, "Copy numbers"), "Copy the ten numbers for the spreadsheet"]], { top: tiles });

  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto(`${BASE}/dashboard/weekly/therapists`);
  const problem = page.locator("td span.secondary", { hasText: "Follow-up problem" }).first();
  await problem.waitFor();
  // The table scrolls sideways inside its box: bring the note into view.
  await problem.evaluate((el) => {
    const wrap = el.closest(".table-wrap");
    if (wrap) wrap.scrollLeft = Math.max(0, el.getBoundingClientRect().left - wrap.getBoundingClientRect().left + wrap.scrollLeft - 640);
  });
  await snap("weekly-therapists", [[problem, "Where a red number points"]], { top: page.locator("#gt-ther") });
  await page.setViewportSize(SIZES.desktop);

  await page.goto(`${BASE}/dashboard/timesheets`);
  await page.locator(".hq-clock").waitFor();
  await page.locator(".hq-clock").click();
  await page.locator(".hq-clock.is-on").waitFor();
  await snap("clock-in", [[page.locator(".hq-clock"), "Clocked in: how long so far. Press to clock out"]], { top: page.locator("body") });
});

console.log("December: stock shop (phone), switched On");

await visit("phone", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/stock/st01`);
  await page.locator(".stock-btn-low").first().waitFor();
  await snap("stock-item", [[page.locator(".stock-btn-low").first(), "Running low"], [page.locator(".stock-btn-out").first(), "We're out"]], { top: page.locator(".stock-card") });
}, { role: "therapist", features: STOCK_ON });

await visit("phone", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/stock/count`);
  await button(page, /^Everything/).click();
  const num = page.locator(".stock-count-number");
  await num.waitFor();
  await num.fill("7");
  await snap("stock-count", [[num, "How many there are"], [button(page, /^Next item/), "Saved as you go"]], { top: page.locator(".stock-count") });
}, { role: "admin", features: STOCK_ON });

console.log("December: Reception TV (desktop, owner), with the TV in a second tab");

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/tv`);
  await page.locator(".tva-slides li").first().waitFor();
  await snap("tv-slides", [[page.locator(".tva-drop"), "Drop pictures here"], [page.locator(".tva-slides li").nth(1).locator(".tva-acts"), "Move, switch off, or More for seconds and dates"]], { top: page.locator("#tva-slides") });
  // The radio on (as its Save would), then the TV opened from the remote's own button, in a second tab.
  await page.evaluate(async () => {
    const s = (await (await fetch("/api/staff/tv")).json()).settings;
    await fetch("/api/staff/tv", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "settings", settings: { ...s, radio: { ...s.radio, enabled: true, volume: 40 } } }) });
  });
  await page.reload();
  const open = page.locator("a.btn", { hasText: "Open the TV" });
  await open.waitFor();
  const [tv] = await Promise.all([page.context().waitForEvent("page"), open.click()]);
  await tv.setViewportSize({ width: 1040, height: 585 });
  await button(tv, "Start display").click();
  await page.bringToFront();
  const next = page.locator(".tvr-tile", { hasText: "Next free appointments" });
  await next.waitFor();
  await page.locator(".tvr-now .tva-name", { hasText: /Welcome|Back to running|Sports|Next/ }).waitFor({ timeout: 20_000 });
  await next.click();
  await page.locator(".tvr-now .tva-name", { hasText: "Next free appointments" }).waitFor({ timeout: 20_000 });
  await page.locator(".tvr-radio .tva-name", { hasText: "Northbank Calm" }).waitFor({ timeout: 20_000 });
  await snap("tv-remote", [[page.locator(".tvr-now"), "What the TV is showing now"], [page.locator(".tvr-pad"), "Back, Pause or Play, and Next work the TV"]], { top: page.locator(".tvr-now") });
  await tv.bringToFront();
  await tv.waitForTimeout(1500);
  await capture(tv, "desktop", "tv-screen", [], {});
});

console.log("December: return patients with nothing to pay");

await visit("phone", async (page, snap) => {
  await page.goto(`${BASE}/`);
  await button(page, /Massage/).first().click();
  await button(page, /^Return Patient/).click();
  const lucy = page.locator("button.option").filter({ hasText: /Lucy/ }).first();
  await page.locator("main button").filter({ hasText: /^60\s*mins/ }).first().click();
  await lucy.waitFor();
  await lucy.click();
  await page.locator("button.slot").first().click();
  await button(page, /^Continue/).first().click();
  await detailsOnFile(page, MAEVE);
  await tickBoxes(page);
  await snap("book-free", [[page.locator(".amount-due").first(), "Nothing to pay online", true], [button(page, "Confirm booking"), "Confirm the booking"]], { bottom: button(page, "Confirm booking") });
});

await visit("desktop", async (page, snap) => {
  await page.goto(`${BASE}/dashboard/book`);
  await page.locator("#patient-lookup").fill("Maeve Lynch");
  const found = page.locator("main button").filter({ hasText: "Maeve Lynch" }).first();
  await found.click();
  await button(page, /Massage/).first().click();
  await button(page, /^Return Patient/).click();
  const lucy = page.locator("button.option").filter({ hasText: /Lucy/ }).first();
  await page.locator("main button").filter({ hasText: /^60\s*mins/ }).first().click();
  await lucy.click();
  await page.locator("button.slot").first().click();
  await button(page, /^Continue/).first().click();
  await page.getByRole("heading", { name: /details/i }).first().waitFor();
  await button(page, /^Continue/).last().click();
  const book = button(page, "Book (no payment needed)");
  await book.waitFor();
  await snap("phone-free", [[page.getByText("No payment needed (return patient)"), "Nothing to take"], [book, "Straight into the diary"]], { top: page.locator("h1") });
}, { role: "admin" });

// What's new's cards: a real picture of each feature that has a page, from this demo.
console.log("What's new cards");
const CARDS = { "reception-tv": "/dashboard/tv", "stock-shop": "/dashboard/stock", "weekly-numbers": "/dashboard/weekly", "weekly-numbers-therapists": "/dashboard/weekly/therapists" };
const READY = { "/dashboard/tv": ".tva-preview .tv-slide.on", "/dashboard/stock": ".stock-card" };
mkdirSync(join(ROOT, "public", "whats-new"), { recursive: true });
for (const [key, path] of Object.entries(CARDS)) {
  const context = await browser.newContext({ viewport: { width: 1560, height: 560 }, deviceScaleFactor: 1, reducedMotion: "reduce", colorScheme: "light" });
  await context.addCookies([{ name: ROLE_COOKIE, value: "owner", url: BASE }]);
  await context.addInitScript((css) => document.addEventListener("DOMContentLoaded", () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }))), HIDE);
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`);
  await page.locator(READY[path] ?? "table").first().waitFor();
  await page.waitForTimeout(900);
  if (path === "/dashboard/tv") await page.locator("#tva-preview").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90));
  if (path.startsWith("/dashboard/weekly")) await page.locator(path.endsWith("therapists") ? "#gt-ther" : "#gt-clinic").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90));
  // The page itself, without the sidebar: the card shows what the feature looks like.
  await page.screenshot({ path: join(ROOT, "public", "whats-new", `${key}.png`), clip: await page.locator(".hq-main").evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: 0, width: r.width, height: Math.min(560, window.innerHeight) }; }) });
  console.log(`  whats-new/${key}.png`);
  await context.close();
}

await browser.close();

const body = Object.entries(shots)
  .map(([id, s]) => `  ${JSON.stringify(id)}: ${JSON.stringify(s)},`)
  .join("\n");
writeFileSync(
  join(ROOT, "core", "guides", "shots.ts"),
  `import type { ShotData } from "./types.ts";\n\n/**\n * Written by scripts/guide-shots.mjs: every picture was captured from this demo, with made-up\n * patients. Don't edit by hand; run \`npm run guide-shots\` against the running demo.\n */\nexport const SHOTS: Record<string, ShotData> = {\n${body}\n};\n`,
);
console.log(`\n${Object.keys(shots).length} screenshots written to public/guide-img`);
if (problems.length) {
  console.log(`\n${problems.length} to look at:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exitCode = 1;
}
