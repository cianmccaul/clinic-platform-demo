/**
 * The reception TV (core/tv.ts): the feed the waiting-room TV reads is a whitelist, so nothing about patients, money
 * or therapists can reach a screen patients look at; slides show in order, inside their dates; opening hours work in
 * Dublin time. Production's tests/tv.test.ts, with the demo's radio (one bundled recording, never a real station) and
 * its six built-in pictures.
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, DEMO_STATION, FEED_KEYS, KEY_PATTERN, SEED_ORDER, inWindow, isOpen, normaliseSettings, publicFeed, slotLabel, soonEnough, weatherWords, type SlideRow } from "@/core/tv";

const now = new Date("2026-12-04T15:30:00Z"); // Fri 4 Dec, 15:30 in Dublin
const row = (o: Partial<SlideRow>): SlideRow => ({ id: "x", kind: "image", position: 0, enabled: true, showFrom: null, showUntil: null, seconds: null, label: "", imageVersion: "1", ...o });

function feed(extra: Partial<Parameters<typeof publicFeed>[0]> = {}) {
  return publicFeed({
    version: "3.abc",
    now,
    slides: [row({ id: "w", kind: "welcome", position: 0 }), row({ id: "a", position: 10 }), row({ id: "n", kind: "next", position: 20 }), row({ id: "r", kind: "review", position: 30 }), row({ id: "u", kind: "numbers", position: 40 })],
    settings: normaliseSettings({ numbers: [{ value: "13", label: "specialists" }], reviews: [{ quote: "Great", name: "Fionn B.", stars: 5 }] }),
    weather: "9° · light rain",
    next: [{ label: "Physiotherapy", iso: "2026-12-07T10:30:00Z" }],
    imageUrl: (id, v) => `/api/tv/img/${id}?v=${v}`,
    ...extra,
  });
}

test("the TV's feed holds only whitelisted keys, at every level", () => {
  // Smuggle extra fields in through every input: none may come out.
  const sneaky = publicFeed({
    version: "1.x",
    now,
    slides: [Object.assign(row({ id: "a" }), { patientName: "Pat Sample", priceCents: 9000 }), row({ id: "n", kind: "next" }), row({ id: "r", kind: "review" }), row({ id: "u", kind: "numbers" }), row({ id: "w", kind: "welcome" })],
    settings: Object.assign(normaliseSettings({ numbers: [{ value: "1", label: "x", revenue: 5 }], reviews: [{ quote: "q", name: "n", stars: 5, email: "a@b.ie" }] }), { secret: "s" }) as any,
    weather: "8°",
    next: [Object.assign({ label: "Physio", iso: "2026-12-07T10:30:00Z" }, { practitioner: "Mark Ryan" })],
    imageUrl: (id, v) => `/i/${id}?v=${v}`,
  });
  const only = (o: object, keys: readonly string[], where: string) => assert.deepEqual(Object.keys(o).filter((k) => !keys.includes(k)), [], `unexpected key in ${where}`);
  only(sneaky, FEED_KEYS.feed, "feed");
  sneaky.slides.forEach((s) => only(s, FEED_KEYS.slide, "slide"));
  only(sneaky.welcome, FEED_KEYS.welcome, "welcome");
  only(sneaky.award, FEED_KEYS.award, "award");
  sneaky.next.forEach((n) => only(n, FEED_KEYS.next, "next"));
  sneaky.numbers.forEach((n) => only(n, FEED_KEYS.number, "numbers"));
  sneaky.reviews.forEach((r) => only(r, FEED_KEYS.review, "reviews"));
  if (sneaky.radio) only(sneaky.radio, FEED_KEYS.radio, "radio");
  assert.doesNotMatch(JSON.stringify(sneaky), /Pat Sample|Mark Ryan|9000|a@b\.ie|secret|revenue/);
});

test("slides come in order; built-in slides with nothing to say are left out", () => {
  assert.deepEqual(feed().slides.map((s) => s.id), ["w", "a", "n", "r", "u"]);
  const empty = feed({ settings: normaliseSettings({}), next: [] });
  assert.deepEqual(empty.slides.map((s) => s.id), ["w", "a"]);
});

test("switched-off slides, slides outside their dates and pictures with no picture don't show", () => {
  const f = feed({
    slides: [row({ id: "off", enabled: false }), row({ id: "old", showUntil: "2026-12-03" }), row({ id: "later", showFrom: "2026-12-05" }), row({ id: "today", showFrom: "2026-12-04", showUntil: "2026-12-04" }), row({ id: "nopic", imageVersion: null })],
  });
  assert.deepEqual(f.slides.map((s) => s.id), ["today"]);
});

test("seconds: the slide's own, else the default for pictures or built-in slides", () => {
  const f = feed({ slides: [row({ id: "a" }), row({ id: "b", seconds: 20 }), row({ id: "w", kind: "welcome" })] });
  assert.deepEqual(f.slides.map((s) => s.seconds), [12, 20, 10]);
});

test("next free: only times in the next 14 days, in Dublin time", () => {
  assert.equal(slotLabel("2026-12-07T10:30:00Z"), "Mon 7 Dec · 10:30");
  assert.equal(slotLabel("2026-07-07T09:30:00Z"), "Tue 7 Jul · 10:30"); // summer time
  assert.equal(soonEnough("2026-12-07T10:30:00Z", now), true);
  assert.equal(soonEnough("2026-12-30T10:30:00Z", now), false);
  assert.equal(soonEnough(null, now), false);
  assert.equal(feed({ next: [{ label: "Physio", iso: "2027-01-30T10:00:00Z" }] }).next.length, 0);
});

test("opening hours and the blank screen, in Dublin time", () => {
  const h = DEFAULT_SETTINGS.hours;
  assert.equal(isOpen(h, now), true); // Fri 15:30
  assert.equal(isOpen(h, new Date("2026-12-06T12:00:00Z")), false); // Sunday
  assert.equal(isOpen(h, new Date("2026-12-04T22:00:00Z")), false); // Fri 22:00
  assert.equal(feed({ settings: normaliseSettings({ blankOutsideHours: true }) }).blank, false);
  assert.equal(feed({ now: new Date("2026-12-06T12:00:00Z"), settings: normaliseSettings({ blankOutsideHours: true }) }).blank, true);
  assert.equal(feed({ now: new Date("2026-12-06T12:00:00Z") }).blank, false); // switch off: never blank
});

test("settings: odd or missing values fall back to safe defaults", () => {
  const s = normaliseSettings({ imageSeconds: 999, nativeSeconds: "x", hours: { mon: { open: "25:00", close: "10:00" }, sun: null }, next: [{ label: "P", typeId: "abc" }, { label: "Q", typeId: "123" }], numbers: [{ value: "", label: "x" }], reviews: [{ quote: "a".repeat(500), name: "N", stars: 9 }] });
  assert.equal(s.imageSeconds, 60);
  assert.equal(s.nativeSeconds, 10);
  assert.deepEqual(s.hours.mon, DEFAULT_SETTINGS.hours.mon);
  assert.equal(s.hours.sun, null);
  assert.deepEqual(s.next, [{ label: "Q", typeId: "123" }]);
  assert.deepEqual(s.numbers, []);
  assert.equal(s.reviews[0].quote.length, 160);
  assert.equal(s.reviews[0].stars, 5);
});

test("show-from / show-until are inclusive Dublin dates", () => {
  assert.equal(inWindow("2026-12-04", "2026-12-04", now), true);
  assert.equal(inWindow(null, "2026-12-03", now), false);
  assert.equal(inWindow(new Date("2026-12-05").toISOString().slice(0, 10), null, new Date("2026-12-04T23:30:00Z")), false);
});

test("the radio starts switched off; switched on it sends only name, stream and volume; odd addresses fall back", () => {
  assert.equal(normaliseSettings({}).radio.enabled, false);
  assert.equal(feed().radio, null);
  const on = feed({ settings: normaliseSettings({ radio: { enabled: true, volume: 250, url: "javascript:alert(1)", secret: "x" } }) });
  assert.deepEqual(on.radio, { name: "Northbank Calm", url: DEMO_STATION.url, volume: 100 });
  // The demo only ever plays its own bundled, public-domain recording: any other address, even a good one, falls back.
  assert.equal(normaliseSettings({ radio: { url: "http://insecure.example/stream" } }).radio.url, DEMO_STATION.url);
  assert.equal(normaliseSettings({ radio: { url: "https://radio.example/live.mp3" } }).radio.url, DEMO_STATION.url);
  assert.match(DEMO_STATION.url, /^\/tv-radio\//);
});

test("weather words, screen keys and the starting order", () => {
  assert.equal(weatherWords(61), "light rain");
  assert.equal(weatherWords(3), "cloudy");
  assert.equal(weatherWords(999), "");
  assert.ok(KEY_PATTERN.test("a".repeat(32)));
  assert.ok(!KEY_PATTERN.test("short"));
  assert.ok(!KEY_PATTERN.test("a".repeat(31) + "/"));
  for (let n = 1; n <= 6; n++) assert.ok(SEED_ORDER.includes(String(n)), `${n}.jpg has a place`);
  assert.equal(SEED_ORDER[0], "welcome");
});
