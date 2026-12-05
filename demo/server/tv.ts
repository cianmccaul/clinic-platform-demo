/**
 * The reception TV in the demo (production's lib/tv.ts, which keeps it in Postgres: core/tv-schema.ts). Owners change it
 * on Clinic › Reception TV; the TV reads publicFeed (core/tv.ts) from /api/tv/feed with its screen key. Every change
 * bumps the version, which the TV checks.
 *
 * Demo differences, each marked where it happens:
 * - pictures are kept as addresses: the six seeded slides are files (public/tv-slides, made for the demo from CC0
 *   photos, CREDITS.md); pictures you upload are kept in this browser as data, like the rest of the demo;
 * - "next free" times come from the demo diary (./diary.ts), where production asks Cliniko;
 * - the weather is made up for the fictional place, and changes through the day; the demo calls no weather service;
 * - a screen's key is also kept as it is (not only its hash) so "Open the TV in a new tab" can open its link.
 */
import { dublinDay } from "@/core/policy";
import { isPhoneOnly } from "@/core/phone-only";
import { BUILT_IN, DEFAULT_SETTINGS, KEY_PATTERN, SEED_ORDER, normaliseSettings, publicFeed, weatherWords, type Feed, type SlideKind, type SlideRow, type TvSettings } from "@/core/tv";
import { PRACTITIONERS, TYPES } from "./clinic";
import { audit, type Db } from "./db";
import { nextAvailable } from "./diary";
import { dataUrlBytes, type Upload } from "./upload";
import { kv } from "./kv";

export type TvSlide = {
  id: string;
  kind: SlideKind;
  position: number;
  enabled: boolean;
  showFrom: string | null;
  showUntil: string | null;
  seconds: number | null;
  label: string;
  /** Demo: the picture's address (a file under /tv-slides, or an uploaded picture's data). Production keeps the bytes. */
  image: string | null;
  kb: number | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};
export type TvScreen = {
  id: string;
  name: string;
  keyHash: string;
  /** Demo only: the key itself, for "Open the TV in a new tab". Production keeps only the hash and shows the link once. */
  demoKey: string | null;
  createdAt: string;
  createdBy: string | null;
  revokedAt: string | null;
};
export type TvStore = { slides: TvSlide[]; settings: unknown; version: number; updatedAt: string; updatedBy: string | null; screens: TvScreen[] };

export class TvError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export type Actor = { id: string; name: string };
const log = (db: Db, now: number, by: Actor, action: string, note?: string) => audit(db, now, { actor: "reception", by: by.name, action: `tv.${action}`, note });

const seedPosition = (token: string) => {
  const i = SEED_ORDER.indexOf(token);
  return i < 0 ? null : i * 10;
};

let idn = 0;
const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `t${Date.now().toString(36)}${(idn++).toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** 32 url-safe characters, like production's randomBytes(24).toString("base64url"). */
function newKey() {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => abc[b % 64]).join("");
}

/**
 * The key's hash. Production stores a SHA-256 (node:crypto); the demo's server answers synchronously in the browser,
 * where SHA-256 is only asynchronous, so it uses FNV-1a (64-bit) instead. Either way, the key isn't what's looked up.
 */
export function keyHash(key: string) {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < key.length; i++) {
    h ^= BigInt(key.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

// ---------------------------------------------------------------- the fictional clinic's TV, as it starts each day

/** The six pictures (public/tv-slides, CREDITS.md), named as an owner would name their uploads. */
export const SEED_PICTURES: { file: string; label: string }[] = [
  { file: "1", label: "Back to running" },
  { file: "2", label: "Sports massage" },
  { file: "3", label: "Pediatric physio" },
  { file: "4", label: "Keep moving" },
  { file: "5", label: "Stretch it out" },
  { file: "6", label: "Book online" },
];

/** What Northbank's owners typed in (all made up for the demo; the reviews say so on the TV). */
export const SEED_SETTINGS: TvSettings = normaliseSettings({
  ...DEFAULT_SETTINGS,
  next: [
    { label: "Physiotherapy", typeId: "201" },
    { label: "Sports massage", typeId: "203" },
    { label: "Pediatric physio", typeId: "215" },
  ],
  numbers: [
    { value: "12", label: "years on Quay Street" },
    { value: "6", label: "therapists under one roof" },
    { value: "2", label: "machines: shockwave and laser" },
    { value: "6", label: "days a week, early and late" },
  ],
  reviews: [
    { quote: "Sorted my knee out in four sessions. Back running the quays by the end of the month.", name: "Aoife R.", stars: 5 },
    { quote: "Clear plan from the first visit, and exercises I actually did. Easy to book online.", name: "Declan M.", stars: 5 },
    { quote: "Lovely with our seven-year-old. She can't wait to show them how far she can hop now.", name: "Orla K.", stars: 5 },
    { quote: "The sports massage before the half marathon made all the difference.", name: "Fionn B.", stars: 5 },
  ],
});

function seedTv(now: number): TvStore {
  const at = new Date(now).toISOString();
  const slide = (kind: SlideKind, token: string, o: Partial<TvSlide> = {}): TvSlide => ({
    id: uuid(), kind, position: seedPosition(token) ?? 0, enabled: true, showFrom: null, showUntil: null, seconds: null, label: "", image: null, kb: null,
    createdAt: at, updatedAt: at, updatedBy: null, ...o,
  });
  const key = newKey();
  return {
    // The built-in slides once each (production switches Numbers and Review on once an owner fills them in; Northbank has).
    slides: [
      ...BUILT_IN.map((k) => slide(k, k)),
      ...SEED_PICTURES.map((p) => slide("image", p.file, { label: p.label, image: `/tv-slides/${p.file}.jpg` })),
    ],
    settings: SEED_SETTINGS,
    version: 1,
    updatedAt: at,
    updatedBy: null,
    screens: [{ id: uuid(), name: "Reception TV", keyHash: keyHash(key), demoKey: key, createdAt: at, createdBy: "Ruth Doyle", revokedAt: null }],
  };
}

/** The TV's store, made on first use (so a clinic saved earlier today keeps working). */
export function tvStore(db: Db, now: number): TvStore {
  return (db.tv ??= seedTv(now));
}

function bump(db: Db, now: number, by?: Actor) {
  const t = tvStore(db, now);
  t.version += 1;
  t.updatedAt = new Date(now).toISOString();
  if (by) t.updatedBy = by.name;
}

// ---------------------------------------------------------------- slides

export type AdminSlide = SlideRow & { width: number | null; height: number | null; kb: number | null; updatedAt: string; img: string | null };

export function listSlides(db: Db, now: number): AdminSlide[] {
  return [...tvStore(db, now).slides]
    .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      position: r.position,
      enabled: r.enabled,
      showFrom: r.showFrom,
      showUntil: r.showUntil,
      seconds: r.seconds,
      label: r.label,
      imageVersion: r.kind === "image" && r.image ? String(new Date(r.updatedAt).getTime()) : null,
      width: r.kind === "image" ? 1920 : null,
      height: r.kind === "image" ? 1080 : null,
      kb: r.kb,
      updatedAt: r.updatedAt,
      img: r.kind === "image" ? r.image : null,
    }));
}

export const UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
/** Demo: the browser keeps your pictures in its own storage, which is small, so only a few of your own fit at once. */
export const DEMO_UPLOADS_MAX = 6;

/** First bytes of a PNG, JPEG or WebP. */
export function sniff(b: ArrayLike<number>): boolean {
  if (b.length < 12) return false;
  const at = (i: number, ...v: number[]) => v.every((x, j) => b[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return true;
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return true;
  return at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
}

/**
 * Adds a picture as a slide: resized to fill 1920×1080 (cropping any edge that doesn't fit), saved as JPEG (in the
 * demo, by the browser before this runs: demo/uploads.ts). A file named like the clinic's originals (1.jpg … 6.jpg)
 * lands in the starting order; anything else goes last. Returns a warning when the picture isn't close to 16:9 or is small.
 */
export function addImage(db: Db, now: number, by: Actor, input: Upload): { id: string; warning: string | null } {
  if (input.size > UPLOAD_MAX_BYTES) throw new TvError("That picture is too big. Choose one under 15 MB.", 413);
  if (!sniff(input.head)) throw new TvError("That file isn't a PNG, JPEG or WebP picture.", 415);
  if (!input.dataUrl || !input.srcWidth || !input.srcHeight) throw new TvError("That picture couldn't be read. Try another.");
  const t = tvStore(db, now);
  const own = t.slides.filter((s) => s.kind === "image" && s.image?.startsWith("data:"));
  if (own.length >= DEMO_UPLOADS_MAX) throw new TvError(`The demo keeps up to ${DEMO_UPLOADS_MAX} of your own pictures in this browser. Delete one first.`, 409);
  const ratio = input.srcWidth / input.srcHeight;
  const warning =
    Math.abs(ratio - 16 / 9) > 0.04
      ? "This picture isn't 16:9, so its edges were cropped to fill the screen. Check it in Preview."
      : input.srcWidth < 1280
        ? "This picture is small, so it may look soft on the TV. A 1920×1080 version will look sharper."
        : null;
  const base = input.name.replace(/\.[a-z0-9]+$/i, "").trim().slice(0, 60);
  const last = Math.max(0, ...t.slides.map((s) => s.position));
  const position = seedPosition(base) ?? last + 10;
  const id = uuid();
  const at = new Date(now).toISOString();
  t.slides.push({
    id, kind: "image", position, enabled: true, showFrom: null, showUntil: null, seconds: null, label: base, image: input.dataUrl,
    kb: Math.round(dataUrlBytes(input.dataUrl) / 1024), createdAt: at, updatedAt: at, updatedBy: by.name,
  });
  bump(db, now, by);
  log(db, now, by, "slide.add", base);
  return { id, warning };
}

export type SlidePatch = { enabled?: boolean; showFrom?: string | null; showUntil?: string | null; seconds?: number | null; label?: string };

export function updateSlide(db: Db, now: number, by: Actor, id: string, p: SlidePatch) {
  if (p.showFrom && p.showUntil && p.showFrom > p.showUntil) throw new TvError("The 'show until' date is before the 'show from' date.");
  const s = tvStore(db, now).slides.find((x) => x.id === id);
  if (!s) throw new TvError("That slide isn't there any more. Reload the page.", 404);
  const keys = (["enabled", "showFrom", "showUntil", "seconds", "label"] as const).filter((k) => p[k] !== undefined);
  if (!keys.length) return;
  for (const k of keys) (s as Record<string, unknown>)[k] = p[k];
  s.updatedBy = by.name;
  bump(db, now, by);
}

export function reorder(db: Db, now: number, by: Actor, ids: string[]) {
  const slides = tvStore(db, now).slides;
  for (const [i, id] of ids.entries()) {
    const s = slides.find((x) => x.id === id);
    if (s) s.position = (i + 1) * 10;
  }
  bump(db, now, by);
}

export function deleteSlide(db: Db, now: number, by: Actor, id: string) {
  const t = tvStore(db, now);
  const s = t.slides.find((x) => x.id === id && x.kind === "image");
  if (!s) throw new TvError("Only pictures can be deleted. Switch a built-in slide off instead.", 404);
  t.slides = t.slides.filter((x) => x !== s);
  bump(db, now, by);
  log(db, now, by, "slide.delete", s.label);
}

// ---------------------------------------------------------------- settings

export function getSettings(db: Db, now: number): { settings: TvSettings; version: number } {
  const t = tvStore(db, now);
  return { settings: normaliseSettings(t.settings), version: t.version };
}

export function saveSettings(db: Db, now: number, by: Actor, settings: unknown) {
  const clean = normaliseSettings(settings);
  tvStore(db, now).settings = clean;
  bump(db, now, by);
  log(db, now, by, "settings");
  return clean;
}

/** "Refresh the TV now": the TV reloads the page at its next check. */
export function reloadScreens(db: Db, now: number, by: Actor) {
  bump(db, now, by);
  log(db, now, by, "reload");
}

// ---------------------------------------------------------------- screens

export function createScreen(db: Db, now: number, by: Actor, name: string): { id: string; key: string } {
  const id = uuid();
  const key = newKey();
  tvStore(db, now).screens.push({ id, name, keyHash: keyHash(key), demoKey: key, createdAt: new Date(now).toISOString(), createdBy: by.name, revokedAt: null });
  log(db, now, by, "screen.add", name);
  return { id, key };
}

export function listScreens(db: Db, now: number) {
  return tvStore(db, now)
    .screens.filter((s) => !s.revokedAt)
    .map((s) => {
      const seen = kv.get<number>(`tv:remote:seen:${s.id}`);
      return { id: s.id, name: s.name, createdAt: s.createdAt, createdBy: s.createdBy, lastSeenAt: seen ? new Date(seen).toISOString() : null, demoKey: s.demoKey };
    });
}

export function revokeScreen(db: Db, now: number, by: Actor, id: string) {
  const s = tvStore(db, now).screens.find((x) => x.id === id && !x.revokedAt);
  if (!s) throw new TvError("That screen isn't there any more. Reload the page.", 404);
  s.revokedAt = new Date(now).toISOString();
  s.demoKey = null;
  log(db, now, by, "screen.revoke", s.name);
}

/**
 * The screen a key belongs to (not revoked), marking it seen. Null for anything else. Demo: "seen" goes to the pretend
 * Redis (./kv.ts), because the TV only reads (GET), and the demo saves its data only on a change.
 */
export function screenForKey(db: Db, key: string | null): { id: string } | null {
  if (!key || !KEY_PATTERN.test(key)) return null;
  const h = keyHash(key);
  const s = (db.tv?.screens ?? []).find((x) => x.keyHash === h && !x.revokedAt);
  if (!s) return null;
  kv.set(`tv:remote:seen:${s.id}`, Date.now(), { ex: 7 * 86_400 });
  return { id: s.id };
}

// ---------------------------------------------------------------- live bits

/**
 * "7° · light rain", made up for the fictional place: the same all hour, different through the day, and believable for
 * the month. Production asks Open-Meteo for the clinic's real address every 30 minutes.
 */
export function weatherLine(now: number): string {
  const d = new Date(now);
  const month = Number(dublinDay(d.toISOString()).slice(5, 7));
  const seed = Number(dublinDay(d.toISOString()).replace(/-/g, "")) * 24 + d.getUTCHours();
  // Two numbers from 0 to 1 for this hour (a small integer hash), one for the temperature and one for the sky.
  const roll = (salt: number) => ((Math.imul(seed ^ salt, 2654435761) >>> 0) % 1000) / 1000;
  const base = [6, 6, 7, 9, 12, 15, 17, 17, 15, 12, 9, 7][month - 1];
  const t = Math.round(base - 2 + roll(0x9e37) * 5);
  const codes = [1, 2, 3, 3, 61, 61, 63, 80, 51, 2];
  const words = weatherWords(codes[Math.floor(roll(0x85eb) * codes.length)]);
  return `${t}°${words ? ` · ${words}` : ""}`;
}

/**
 * The earliest online-bookable time for one appointment type, across everyone shown online for it (as the booking page
 * does), from the demo diary. Times only: no names.
 */
export function nextFreeFor(db: Db, now: number, typeId: string): string | null {
  if (!TYPES.some((t) => t.id === typeId && t.show_in_online_bookings)) return null;
  const bookable = PRACTITIONERS.filter((p) => p.show_in_online_bookings && !isPhoneOnly(p.id) && p.offers.includes(typeId));
  const times = bookable.map((p) => nextAvailable(db, p.id, typeId, now)).filter((t): t is string => !!t);
  return times.sort()[0] ?? null;
}

/** The online appointment types, for "Next free appointments" in the dashboard. */
export const onlineTypes = () => TYPES.filter((t) => t.show_in_online_bookings).map((t) => ({ id: t.id, name: t.name, category: t.category }));

// ---------------------------------------------------------------- the feed

/** Demo: the TV's version also carries the demo's "deploy", so a new version of the demo reloads the TV, as production's does. */
export const DEMO_DEPLOY = "demo-2026-12";

export function buildFeed(db: Db, now: number): Feed {
  const { settings, version } = getSettings(db, now);
  const slides = listSlides(db, now);
  const shown = slides.filter((s) => s.enabled);
  const wantNext = shown.some((s) => s.kind === "next") && settings.next.length > 0;
  const wantWeather = shown.some((s) => s.kind === "welcome");
  const next = wantNext ? settings.next.map((n) => ({ label: n.label, iso: nextFreeFor(db, now, n.typeId) })) : [];
  const pictures = new Map(slides.map((s) => [s.id, s.img]));
  return publicFeed({
    version: `${version}.${DEMO_DEPLOY}`,
    now: new Date(now),
    slides,
    settings,
    weather: wantWeather ? weatherLine(now) : null,
    next,
    // Production: /api/tv/img/<id>?v=<version>&k=<key>. Demo: the picture's own address (a file, or your upload's data).
    imageUrl: (id) => pictures.get(id) ?? "",
  });
}
