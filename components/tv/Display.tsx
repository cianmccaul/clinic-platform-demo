"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { TV_PLACE, type Feed, type FeedSlide } from "@/core/tv";

/**
 * The reception TV's slideshow (app/tv). Reads /api/tv/feed with the screen's key every minute and applies changes
 * between slides; reloads itself only when a new version of the Hub is deployed. Kept small on purpose: the LG TV's
 * browser runs it all day.
 *
 * Remote: every few seconds it tells /api/tv/remote what it's showing and takes the latest command from the dashboard
 * (Back, Pause, Play, Next, Show a slide). The TV's own remote works too: ◀ ▶ step, OK pauses and plays.
 *
 * Radio (when switched on in the dashboard): plays the stream quietly under the slides, reconnects by itself if it drops,
 * and takes On / Off / volume from the remote. TV browsers only allow sound after one key press, so it starts with OK on
 * "Start display"; if it can't, it tells the remote ("blocked").
 *
 * Offline (public/tv-sw.js): the page, its code, the feed and every picture are kept on the TV, so the link opens and
 * runs with no Wi-Fi. Weather and "next free" times drop out once the saved feed is more than 2 hours old.
 *
 * Demo: the "server" is in this browser (demo/server), so the TV reads its feed every 5 seconds instead of every minute,
 * and a remote command reaches it straight away: the demo's pretend Redis tells this tab when one arrives (demo/server/kv.ts).
 */
const POLL_MS = 5_000; // production: 60_000
const REMOTE_IDLE_MS = 15_000; // the server says 0.6s instead while someone has the remote open
const STALE_MS = 2 * 60 * 60_000;
const AUTO_RESUME_MS = 15 * 60_000;
const STORE = "northbank-tv-feed";
const TZ = "Europe/Dublin";

type Stored = { feed: Feed; savedAt: number };
function loadStored(): Stored | null {
  try {
    const s = localStorage.getItem(STORE);
    const v = s ? JSON.parse(s) : null;
    return v && v.feed ? (v as Stored) : null;
  } catch {
    return null;
  }
}
const deployOf = (v: string) => v.split(".").slice(1).join(".");
const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Keep every picture in the TV's own cache (the service worker stores what's fetched), and drop old ones. Demo: the
 * pictures are files under /tv-slides (production: /api/tv/img/…); one you upload is already data in the feed.
 */
async function warmPictures(slides: FeedSlide[]) {
  const urls = slides.flatMap((s) => (s.kind === "image" && !s.img.startsWith("data:") ? [s.img] : []));
  for (const u of urls) await fetch(u).catch(() => null);
  try {
    if (!("caches" in window)) return;
    const c = await caches.open("northbank-tv-v1");
    const keep = new Set(urls.map((u) => new URL(u, location.href).href));
    for (const req of await c.keys()) if (req.url.includes("/tv-slides/") && !keep.has(req.url)) await c.delete(req);
  } catch {}
}

/**
 * `bookLabel`: the booking address for the QR code. `preview`: Clinic › Reception TV draws the same slideshow inside
 * the page (an owner's session, ?preview=1), starting at once, with Back / Pause / Next under it.
 * Demo: the booking address is wherever this demo is open (left empty, it's read from the browser), so the code opens
 * the demo's own booking page.
 */
export function Display({ bookLabel = "", preview = false }: { bookLabel?: string; preview?: boolean }) {
  const [book, setBook] = useState(bookLabel);
  const [bookHref, setBookHref] = useState(bookLabel ? `https://${bookLabel}` : "");
  useEffect(() => {
    if (bookLabel) return;
    setBook(location.host);
    setBookHref(location.origin);
  }, [bookLabel]);
  const qr = useMemo(() => (bookHref ? renderSVG(bookHref, { border: 0, blackColor: "#0F2235", whiteColor: "#FFFFFF" }) : ""), [bookHref]);
  const boxRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [freshAt, setFreshAt] = useState(0);
  const [problem, setProblem] = useState<"" | "nokey" | "refused">("");
  const [started, setStarted] = useState(preview);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [scale, setScale] = useState(1);
  const [reviewAt, setReviewAt] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const pending = useRef<Feed | null>(null);
  const firstDeploy = useRef<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const lastSeq = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [radio, setRadio] = useState<"playing" | "off" | "blocked" | "loading">("off");
  const [radioWant, setRadioWant] = useState(true);
  const [vol, setVol] = useState<number | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Who we are: a screen key (?k=) or an owner's Preview (?preview=1). Offline copy for the TV only.
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (preview || p.get("preview") === "1") setQuery("preview=1");
    else if (p.get("k")) setQuery(`k=${encodeURIComponent(p.get("k")!)}`);
    else setProblem("nokey");
    if (!preview) {
      const stored = loadStored();
      if (stored) {
        setFeed(stored.feed);
        setFreshAt(stored.savedAt);
      }
      if ("serviceWorker" in navigator) navigator.serviceWorker.register("/tv-sw.js", { scope: "/tv" }).catch(() => {});
    }
  }, [preview]);

  // The feed, every minute. New content waits for the next slide; a new deploy reloads the page.
  useEffect(() => {
    if (!query) return;
    let stop = false;
    const pull = async () => {
      try {
        const r = await fetch(`/api/tv/feed?${query}`, { cache: "no-store" });
        if (r.status === 401 || r.status === 404) return setProblem("refused");
        if (!r.ok) return;
        const f = (await r.json()) as Feed;
        if (stop) return;
        setProblem("");
        const offline = r.headers.get("x-tv-offline") === "1";
        if (!offline) {
          if (firstDeploy.current === null) firstDeploy.current = deployOf(f.version);
          else if (!preview && deployOf(f.version) !== firstDeploy.current) return location.reload();
          setFreshAt(Date.now());
          if (!preview) {
            try {
              localStorage.setItem(STORE, JSON.stringify({ feed: f, savedAt: Date.now() }));
            } catch {}
            warmPictures(f.slides);
          }
        }
        setFeed((cur) => {
          if (!cur || cur.slides.length === 0) return f;
          pending.current = f;
          return cur;
        });
      } catch {
        // Offline with nothing saved yet: keep showing what we have.
      }
    };
    pull();
    const t = setInterval(pull, preview ? 15_000 : POLL_MS);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [query, preview]);

  // Fit the 1920×1080 stage to the screen (or to the preview box).
  useEffect(() => {
    const box = boxRef.current;
    const fit = () => (preview && box ? setScale(box.clientWidth / 1920) : setScale(Math.min(innerWidth / 1920, innerHeight / 1080)));
    fit();
    const ro = preview && box ? new ResizeObserver(fit) : null;
    if (ro && box) ro.observe(box);
    if (!preview) addEventListener("resize", fit);
    return () => {
      ro?.disconnect();
      removeEventListener("resize", fit);
    };
  }, [preview, problem]);

  // The clock.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);

  const slides = feed?.slides ?? [];
  const at = slides.length ? mod(i, slides.length) : 0;
  const cur: FeedSlide | undefined = slides[at];

  // ---- radio
  const stream = !preview ? (feed?.radio ?? null) : null;
  const volume = vol ?? stream?.volume ?? 30;
  const startRadio = useCallback(() => {
    const a = audioRef.current;
    if (!a || !stream) return;
    clearTimeout(retry.current);
    a.volume = Math.max(0, Math.min(1, volume / 100));
    if (a.src !== stream.url && !a.src.startsWith(stream.url)) a.src = stream.url;
    setRadio("loading");
    a.play().then(
      () => setRadio("playing"),
      (e: unknown) => setRadio((e as { name?: string })?.name === "NotAllowedError" ? "blocked" : "off")
    );
  }, [stream, volume]);
  const stopRadio = useCallback(() => {
    clearTimeout(retry.current);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    setRadio("off");
  }, []);
  // Switched off in the dashboard, or the station changed.
  useEffect(() => {
    if (!stream) {
      if (radio !== "off") stopRadio();
      return;
    }
    if (started && radioWant && radio !== "playing" && radio !== "loading") startRadio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream?.url, started]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
  }, [volume]);
  // A stream that drops or stalls: try again in 5 seconds, for as long as it's meant to be on.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const again = () => {
      if (!radioWant || !stream) return;
      setRadio("loading");
      clearTimeout(retry.current);
      retry.current = setTimeout(() => {
        if (!a.paused && a.readyState >= 3) return setRadio("playing"); // it recovered by itself
        a.src = `${stream.url}${stream.url.includes("?") ? "&" : "?"}t=${Date.now()}`;
        a.play().then(() => setRadio("playing"), () => setRadio("off"));
      }, 5000);
    };
    a.addEventListener("error", again);
    a.addEventListener("ended", again);
    a.addEventListener("stalled", again);
    return () => {
      a.removeEventListener("error", again);
      a.removeEventListener("ended", again);
      a.removeEventListener("stalled", again);
    };
  }, [radioWant, stream]);

  const applyPending = () => {
    if (pending.current) {
      setFeed(pending.current);
      pending.current = null;
    }
  };
  const step = useCallback((by: number) => {
    applyPending();
    setI((n) => n + by);
  }, []);
  const show = useCallback(
    (id: string) => {
      const target = (pending.current ?? feed)?.slides.findIndex((s) => s.id === id) ?? -1;
      applyPending();
      if (target >= 0) {
        setI(target);
        setPaused(true);
      }
    },
    [feed]
  );

  // Each slide's timer and the progress bar. Paused: the bar empties and nothing moves.
  useEffect(() => {
    if (!started || !cur || feed?.blank) return;
    if (cur.kind === "review") setReviewAt((n) => n + 1);
    const bar = barRef.current;
    if (bar) {
      bar.style.transition = "none";
      bar.style.width = "0";
      void bar.offsetWidth;
    }
    if (paused) return;
    if (bar) {
      bar.style.transition = `width ${cur.seconds}s linear`;
      bar.style.width = "100%";
    }
    const t = setTimeout(() => step(1), cur.seconds * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, i, slides.length, feed?.blank, paused]);

  // Nobody left it paused for ever: it carries on by itself after 15 minutes.
  useEffect(() => {
    if (!paused) return;
    const t = setTimeout(() => setPaused(false), AUTO_RESUME_MS);
    return () => clearTimeout(t);
  }, [paused, i]);

  // The dashboard's remote: report what's on screen, act on a new command.
  const live = useRef({ id: cur?.id ?? "", paused, step, show, radio, volume, startRadio, stopRadio });
  live.current = { id: cur?.id ?? "", paused, step, show, radio, volume, startRadio, stopRadio };
  useEffect(() => {
    if (preview || !query?.startsWith("k=")) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asking = false;
    const tick = async () => {
      if (asking) return;
      asking = true;
      clearTimeout(timer);
      let wait = REMOTE_IDLE_MS;
      try {
        const l = live.current;
        const r = await fetch(`/api/tv/remote?${query}&at=${encodeURIComponent(l.id)}&paused=${l.paused ? 1 : 0}&radio=${l.radio}&vol=${l.volume}`, { cache: "no-store" });
        if (!r.ok || stop) return;
        const c = (await r.json()) as { seq: number; action?: string; slideId?: string; wait?: number };
        if (typeof c.wait === "number") wait = Math.min(60_000, Math.max(500, c.wait));
        if (typeof c.seq !== "number") return;
        if (lastSeq.current === null) {
          lastSeq.current = c.seq; // an old command from before this page opened: ignore it
          return;
        }
        if (c.seq <= lastSeq.current) return;
        lastSeq.current = c.seq;
        setStarted(true);
        if (c.action === "next") live.current.step(1);
        else if (c.action === "prev") live.current.step(-1);
        else if (c.action === "pause") setPaused(true);
        else if (c.action === "play") setPaused(false);
        else if (c.action === "show" && c.slideId) live.current.show(c.slideId);
        else if (c.action === "radio-on") {
          setRadioWant(true);
          live.current.startRadio();
        } else if (c.action === "radio-off") {
          setRadioWant(false);
          live.current.stopRadio();
        } else if (c.action === "vol-up") setVol(Math.min(100, live.current.volume + 10));
        else if (c.action === "vol-down") setVol(Math.max(0, live.current.volume - 10));
      } catch {
      } finally {
        asking = false;
        if (!stop) timer = setTimeout(tick, wait);
      }
    };
    tick();
    // Demo: a command from the dashboard in another tab arrives here at once (demo/server/kv.ts), so ask now.
    const nudge = (e: Event) => {
      if (String((e as CustomEvent).detail).startsWith("tv:remote:cmd:")) tick();
    };
    addEventListener("demo-kv", nudge);
    return () => {
      stop = true;
      clearTimeout(timer);
      removeEventListener("demo-kv", nudge);
    };
  }, [query, preview]);

  // Start: OK on the remote (Enter) or a click goes full screen; nobody there, it starts anyway after 20 seconds.
  const begin = useCallback(() => {
    if (started) return;
    setStarted(true);
    if (radioWant) startRadio(); // inside the key press, so the TV's browser allows the sound
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      const r = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => {});
    } catch {}
  }, [started, radioWant, startRadio]);
  useEffect(() => {
    if (preview) return;
    const auto = setTimeout(() => setStarted(true), 20_000);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!started) begin();
        else if (stream && radioWant && live.current.radio === "blocked") startRadio();
        else setPaused((p) => !p);
      } else if (started && e.key === "ArrowRight") step(1);
      else if (started && e.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", key);
    return () => {
      clearTimeout(auto);
      removeEventListener("keydown", key);
    };
  }, [begin, preview, started, step, stream, radioWant, startRadio]);

  if (problem === "nokey" || problem === "refused")
    return (
      <div className={preview ? "tv tv-embed" : "tv"} ref={boxRef}>
        <div className="tv-msg">
          <div>
            <h1>This screen isn&apos;t set up</h1>
            <p>Open the screen link from Clinic › Reception TV in the dashboard.</p>
          </div>
        </div>
      </div>
    );

  const stale = !preview && Date.now() - freshAt > STALE_MS;
  const hour = Number(now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }));
  const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const review = feed && feed.reviews.length ? feed.reviews[(reviewAt + feed.reviews.length - 1) % feed.reviews.length] : null;
  const near = (n: number) => slides.length > 0 && (n === at || n === mod(at + 1, slides.length) || n === mod(at - 1, slides.length));
  const nextRows = stale ? [] : (feed?.next ?? []);
  const weather = stale ? null : feed?.welcome.weather;

  const screen = (
    <div className={preview ? "tv tv-embed" : "tv"} ref={boxRef}>
      <div className="tv-stage" aria-hidden="true" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        {slides.map((s, n) => {
          const cls = `tv-slide${n === at ? " on" : ""}`;
          if (s.kind === "image")
            // eslint-disable-next-line @next/next/no-img-element
            return <section key={s.id} className={cls}>{near(n) && <img className="tv-full" src={s.img} alt="" />}</section>;
          if (s.kind === "welcome")
            return (
              <section key={s.id} className={`${cls} tv-nat tv-welcome`}>
                <div className="tv-wel">
                  <div>
                    <p className="tv-lead" style={{ margin: "0 0 22px", fontSize: 44 }}>Good {greeting}, and welcome to</p>
                    <h1 className="tv-h1" style={{ fontSize: 150 }}>Northbank</h1>
                    <p className="tv-lead">{feed!.welcome.line}</p>
                  </div>
                  <div>
                    <div className="tv-clock">{now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</div>
                    <div className="tv-date">{now.toLocaleDateString("en-IE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" })}</div>
                    {weather && <div className="tv-wx">{weather} in {TV_PLACE}</div>}
                  </div>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="tv-logo" src="/northbank-wordmark-dark.svg" alt="" />
              </section>
            );
          if (s.kind === "next")
            return (
              <section key={s.id} className={`${cls} tv-nat`}>
                <div className="tv-nx">
                  <div>
                    <h2 className="tv-h2">{nextRows.length ? "Next free appointments" : "Book your next visit"}</h2>
                    {nextRows.length > 0 ? (
                      <div className="tv-rows">
                        {nextRows.map((r) => (
                          <div className="tv-row" key={r.label}>
                            <b>{r.label}</b>
                            <span>{r.when}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="tv-lead">Scan the code, or ask at reception.</p>
                    )}
                  </div>
                  <div className="tv-qr">
                    <div dangerouslySetInnerHTML={{ __html: qr }} />
                    <p>Scan to book</p>
                    <small>{book}</small>
                  </div>
                </div>
              </section>
            );
          if (s.kind === "numbers")
            return (
              <section key={s.id} className={`${cls} tv-nat`}>
                <p className="tv-eyebrow">{feed!.award.line}</p>
                <h1 className="tv-h1">{feed!.award.title}</h1>
                <div className="tv-nums">
                  {feed!.numbers.map((x) => (
                    <div key={x.label}>
                      <div className="tv-n">{x.value}</div>
                      <div className="tv-nl">{x.label}</div>
                    </div>
                  ))}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="tv-logo" src="/northbank-wordmark-dark.svg" alt="" />
              </section>
            );
          return (
            <section key={s.id} className={`${cls} tv-nat tv-review`}>
              {review && (
                <>
                  <div className="tv-stars">{"★".repeat(review.stars)}</div>
                  <p className="tv-q">“{review.quote}”</p>
                  {/* Demo: every review is made up, and the TV says so (production: "· Google review"). */}
                  <p className="tv-who">{review.name} · Sample review, made up for this demo</p>
                </>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="tv-logo" src="/northbank-wordmark.svg" alt="" />
            </section>
          );
        })}
        <div className="tv-bar" ref={barRef} />
        {!preview && <audio ref={audioRef} preload="none" />}
      </div>
      {feed?.blank && !preview && <div className="tv-blank" />}
      {preview && slides.length === 0 && <div className="tv-msg">Nothing to show yet: add pictures or switch a slide on.</div>}
      {!started && (
        <div className="tv-start">
          <div>
            <button autoFocus onClick={begin}>Start display</button>
            <p>Press OK on the remote</p>
          </div>
        </div>
      )}
    </div>
  );

  if (!preview) return screen;
  return (
    <div>
      {screen}
      {slides.length > 0 && (
        <div className="tv-ctrl" role="group" aria-label="Preview controls">
          <button className="tva-icon" aria-label="Previous slide" onClick={() => step(-1)}>◀</button>
          <button className="tva-icon tv-ctrl-play" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>{paused ? "▶ Play" : "❚❚ Pause"}</button>
          <button className="tva-icon" aria-label="Next slide" onClick={() => step(1)}>▶</button>
          <span className="tva-meta">
            {at + 1} of {slides.length}
          </span>
        </div>
      )}
    </div>
  );
}
