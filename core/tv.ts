/**
 * The reception TV (Clinic › Reception TV, 4 Dec 2026): a slideshow the waiting-room TV shows from the booking site's /tv.
 * Patients see it, so the feed the TV reads is built from a whitelist here (publicFeed) and tests/core/tv.test.ts fails
 * if any other key appears: no patient, no money, no therapist figures. Pure, unit-tested.
 *
 * Demo: production's module with the fictional clinic's words. Two differences, both about the radio: the station is a
 * royalty-free recording bundled with the demo (public/tv-radio, CREDITS.md), never a real station, and its address
 * can't be changed, where production takes any station's https stream.
 */

export const SLIDE_KINDS = ["image", "welcome", "next", "numbers", "review"] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];
export const BUILT_IN: Exclude<SlideKind, "image">[] = ["welcome", "next", "numbers", "review"];
export const BUILT_IN_LABEL: Record<Exclude<SlideKind, "image">, string> = {
  welcome: "Welcome, clock and weather",
  next: "Next free appointments",
  numbers: "Award and clinic numbers",
  review: "Google review (samples in the demo)",
};

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
/** "08:00"–"21:00", or null for closed. */
export type Hours = Record<Day, { open: string; close: string } | null>;

export type NextService = { label: string; typeId: string };
export type ClinicNumber = { value: string; label: string };
export type Review = { quote: string; name: string; stars: number };
/** Background radio (4 Dec 2026): off until an owner switches it on. `volume` 0–100 is where the TV starts. */
export type Radio = { enabled: boolean; name: string; url: string; volume: number };
/**
 * Demo: the only "stream" there is. A made-up station name over three public-domain (CC0) piano recordings joined into
 * one file (public/tv-radio, credited in CREDITS.md). Production fills in a real station's own https stream instead.
 */
export const DEMO_STATION = { name: "Northbank Calm", url: "/tv-radio/northbank-calm.mp3" } as const;
/** Demo: the addresses the radio may play. Anything else (a real station's stream, say) falls back to DEMO_STATION. */
export const BUNDLED_STREAMS: readonly string[] = [DEMO_STATION.url];
/** The fictional place the welcome slide's weather is for. */
export const TV_PLACE = "Northbank";

export type TvSettings = {
  welcomeLine: string;
  imageSeconds: number;
  nativeSeconds: number;
  hours: Hours;
  blankOutsideHours: boolean;
  next: NextService[];
  awardLine: string;
  awardTitle: string;
  numbers: ClinicNumber[];
  reviews: Review[];
  radio: Radio;
};

export const DEFAULT_SETTINGS: TvSettings = {
  welcomeLine: "Take a seat. Your practitioner will come and collect you.",
  imageSeconds: 12,
  nativeSeconds: 10,
  hours: { mon: { open: "08:00", close: "21:00" }, tue: { open: "08:00", close: "21:00" }, wed: { open: "08:00", close: "21:00" }, thu: { open: "08:00", close: "21:00" }, fri: { open: "08:00", close: "20:00" }, sat: { open: "09:00", close: "14:00" }, sun: null },
  blankOutsideHours: false,
  next: [],
  awardLine: "Northbank Community Health Awards 2026",
  awardTitle: "Physio Clinic of the Year",
  numbers: [],
  reviews: [],
  radio: { enabled: false, name: DEMO_STATION.name, url: DEMO_STATION.url, volume: 30 },
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.trim().slice(0, max) : fallback);
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

/** A stored value made safe: anything missing or odd falls back to the default. */
export function normaliseSettings(v: unknown): TvSettings {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const hIn = (o.hours && typeof o.hours === "object" ? o.hours : {}) as Record<string, unknown>;
  const hours = Object.fromEntries(
    DAYS.map((day) => {
      if (!(day in hIn)) return [day, d.hours[day]];
      const h = hIn[day] as { open?: unknown; close?: unknown } | null;
      if (!h || typeof h !== "object") return [day, null];
      const open = String(h.open ?? ""), close = String(h.close ?? "");
      return [day, HHMM.test(open) && HHMM.test(close) && open < close ? { open, close } : d.hours[day]];
    })
  ) as Hours;
  const arr = (x: unknown) => (Array.isArray(x) ? x : []);
  return {
    welcomeLine: str(o.welcomeLine, 120, d.welcomeLine) || d.welcomeLine,
    imageSeconds: num(o.imageSeconds, 5, 60, d.imageSeconds),
    nativeSeconds: num(o.nativeSeconds, 5, 60, d.nativeSeconds),
    hours,
    blankOutsideHours: o.blankOutsideHours === true,
    next: arr(o.next)
      .map((x: any) => ({ label: str(x?.label, 40), typeId: str(x?.typeId, 20) }))
      .filter((x) => x.label && /^\d{1,20}$/.test(x.typeId))
      .slice(0, 3),
    awardLine: str(o.awardLine, 80, d.awardLine),
    awardTitle: str(o.awardTitle, 60, d.awardTitle),
    numbers: arr(o.numbers)
      .map((x: any) => ({ value: str(x?.value, 10), label: str(x?.label, 50) }))
      .filter((x) => x.value && x.label)
      .slice(0, 4),
    reviews: arr(o.reviews)
      .map((x: any) => ({ quote: str(x?.quote, REVIEW_MAX), name: str(x?.name, 40), stars: num(x?.stars, 1, 5, 5) }))
      .filter((x) => x.quote && x.name)
      .slice(0, 20),
    radio: normaliseRadio(o.radio),
  };
}

function normaliseRadio(v: unknown): Radio {
  const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS.radio;
  const url = str(r.url, 300);
  return {
    enabled: r.enabled === true,
    name: str(r.name, 40) || d.name,
    // Production: any https stream. Demo: only the bundled recording.
    url: BUNDLED_STREAMS.includes(url) ? url : d.url,
    volume: num(r.volume, 0, 100, d.volume),
  };
}
export const REVIEW_MAX = 160;

/** Dublin wall-clock parts for an instant. */
export function dublinParts(at: Date): { day: Day; hhmm: string; date: string } {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: String(p.weekday).toLowerCase().slice(0, 3) as Day, hhmm: `${p.hour}:${p.minute}`, date: `${p.year}-${p.month}-${p.day}` };
}

/** Is the clinic open at this instant, by the TV's own opening hours? */
export function isOpen(hours: Hours, at: Date): boolean {
  const { day, hhmm } = dublinParts(at);
  const h = hours[day];
  return !!h && hhmm >= h.open && hhmm < h.close;
}

/** Does a slide's show-from / show-until window include today (Dublin)? Dates are YYYY-MM-DD, inclusive. */
export function inWindow(from: string | null, until: string | null, at: Date): boolean {
  const today = dublinParts(at).date;
  return (!from || today >= from) && (!until || today <= until);
}

/** "Mon 7 Dec · 10:30" in Dublin time. */
export function slotLabel(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-IE", { timeZone: "Europe/Dublin", weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  const time = d.toLocaleTimeString("en-GB", { timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${day} · ${time}`;
}

/** Only slots in the next 14 days are worth showing as "next free". */
export const NEXT_FREE_DAYS = 14;
export function soonEnough(iso: string | null, now: Date): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t > now.getTime() && t - now.getTime() <= NEXT_FREE_DAYS * 86_400_000;
}

/** Open-Meteo's WMO weather codes in plain words. */
export function weatherWords(code: number): string {
  if (code === 0) return "clear skies";
  if (code <= 2) return "partly cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "foggy";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 65) || (code >= 80 && code <= 82)) return code === 61 || code === 80 ? "light rain" : "rain";
  if (code === 66 || code === 67) return "freezing rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95 && code <= 99) return "thunderstorms";
  return "";
}

// ---------------------------------------------------------------- the feed the TV reads

export type SlideRow = { id: string; kind: SlideKind; position: number; enabled: boolean; showFrom: string | null; showUntil: string | null; seconds: number | null; label: string; imageVersion: string | null };

export type FeedSlide =
  | { id: string; kind: "image"; seconds: number; img: string }
  | { id: string; kind: "welcome" | "next" | "numbers" | "review"; seconds: number };

export type Feed = {
  version: string;
  blank: boolean;
  slides: FeedSlide[];
  welcome: { line: string; weather: string | null };
  next: { label: string; when: string }[];
  award: { line: string; title: string };
  numbers: ClinicNumber[];
  reviews: Review[];
  /** Null when the radio is switched off in Clinic › Reception TV. */
  radio: { name: string; url: string; volume: number } | null;
};

/** The allowed keys, for the test that guards against anything else reaching the TV. */
export const FEED_KEYS = {
  feed: ["version", "blank", "slides", "welcome", "next", "award", "numbers", "reviews", "radio"],
  slide: ["id", "kind", "seconds", "img"],
  welcome: ["line", "weather"],
  next: ["label", "when"],
  award: ["line", "title"],
  number: ["value", "label"],
  review: ["quote", "name", "stars"],
  radio: ["name", "url", "volume"],
} as const;

/**
 * Everything the TV gets, from the slides, settings and live bits, field by field (never a spread), so nothing else
 * can ride along. Built-in slides with nothing real to show are left out: Next free with no times, Numbers with no
 * figures, Review with no reviews.
 */
export function publicFeed(p: {
  version: string;
  now: Date;
  slides: SlideRow[];
  settings: TvSettings;
  weather: string | null;
  next: { label: string; iso: string | null }[];
  imageUrl: (id: string, version: string) => string;
}): Feed {
  const s = p.settings;
  const next = p.next.filter((n) => soonEnough(n.iso, p.now)).map((n) => ({ label: String(n.label), when: slotLabel(n.iso!) }));
  const has: Record<Exclude<SlideKind, "image">, boolean> = { welcome: true, next: next.length > 0, numbers: s.numbers.length > 0, review: s.reviews.length > 0 };
  const slides: FeedSlide[] = p.slides
    .filter((r) => r.enabled && inWindow(r.showFrom, r.showUntil, p.now))
    .sort((a, b) => a.position - b.position)
    .flatMap((r): FeedSlide[] => {
      if (r.kind === "image") {
        if (!r.imageVersion) return [];
        return [{ id: String(r.id), kind: "image", seconds: r.seconds ?? s.imageSeconds, img: p.imageUrl(r.id, r.imageVersion) }];
      }
      return has[r.kind] ? [{ id: String(r.id), kind: r.kind, seconds: r.seconds ?? s.nativeSeconds }] : [];
    });
  return {
    version: String(p.version),
    blank: s.blankOutsideHours && !isOpen(s.hours, p.now),
    slides,
    welcome: { line: String(s.welcomeLine), weather: p.weather ? String(p.weather) : null },
    next,
    award: { line: String(s.awardLine), title: String(s.awardTitle) },
    numbers: s.numbers.map((n) => ({ value: String(n.value), label: String(n.label) })),
    reviews: s.reviews.map((r) => ({ quote: String(r.quote), name: String(r.name), stars: Number(r.stars) })),
    radio: s.radio.enabled ? { name: String(s.radio.name), url: String(s.radio.url), volume: Number(s.radio.volume) } : null,
  };
}

/** Screen keys: 32 url-safe characters. Only a hash is stored (lib/tv.ts; in the demo, demo/server/tv.ts). */
export const KEY_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

/** The order a fresh TV starts in: the clinic's pictures (1.jpg … 6.jpg in the demo) with the built-in ones between. */
export const SEED_ORDER = "welcome 1 2 next 3 4 numbers 5 6 review".split(" ");
