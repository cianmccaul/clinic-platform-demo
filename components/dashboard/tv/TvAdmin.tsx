"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { Notice } from "@/components/Brand";
import { DashboardShell } from "@/components/dashboard/staff";
import { Display } from "@/components/tv/Display";
import { BUILT_IN_LABEL, DAYS, REVIEW_MAX, type TvSettings } from "@/core/tv";

/**
 * Clinic › Reception TV (core/tv.ts): what the waiting-room TV shows. A live preview, the slides in order (pictures and
 * the built-in ones), what the built-in slides say, and the screens allowed to show it. Owners and super admins only
 * while the feature is Trying (core/features.ts reception-tv).
 *
 * Demo: production's page, answered by the demo's pretend server (demo/server/routes/tv.ts). Two additions, both marked:
 * "Open the TV in a new tab" on each screen (the remote then works that tab, through the demo's pretend Redis), and the
 * radio's station is a bundled royalty-free recording whose address can't be changed.
 */
type Slide = {
  id: string;
  kind: "image" | "welcome" | "next" | "numbers" | "review";
  enabled: boolean;
  showFrom: string | null;
  showUntil: string | null;
  seconds: number | null;
  label: string;
  imageVersion: string | null;
  kb: number | null;
  /** Demo: the picture's address (production: /api/tv/img/<id>?v=…&preview=1). */
  img: string | null;
};
/** `demoKey`: demo only, so "Open the TV in a new tab" can open the screen's link. */
type Screen = { id: string; name: string; createdAt: string; lastSeenAt: string | null; demoKey?: string | null };
type ScreenState = { slideId: string | null; paused: boolean; at: number; radio?: "playing" | "off" | "blocked" | "loading"; volume?: number };
type Data = { slides: Slide[]; settings: TvSettings; screens: Screen[]; types: { id: string; name: string; category: string }[]; screenBase: string };

const DAY_NAME: Record<string, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { timeZone: "Europe/Dublin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function api(body?: unknown) {
  const r = await fetch("/api/staff/tv", { method: body ? "POST" : "GET", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong. Try again in a minute.");
  return j;
}

/** Big phone photos are shrunk in the browser first (keeps uploads well under the server's limit). */
async function prepare(file: File): Promise<Blob> {
  if (file.size < 3_500_000) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), "image/jpeg", 0.9));
}

export function TvAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [s, setS] = useState<TvSettings | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [newScreen, setNewScreen] = useState<{ url: string; qr: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const j = (await api()) as Data;
      setD(j);
      setS(j.settings);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // What each TV is showing, every second while this page is open (it also keeps the TVs listening fast).
  const [states, setStates] = useState<Record<string, ScreenState | null>>({});
  const [clock, setClock] = useState(0);
  useEffect(() => {
    let stop = false;
    const pull = async () => {
      if (document.hidden) return;
      const j = await fetch("/api/staff/tv?states=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!stop && j?.states) {
        setStates(j.states);
        setClock(j.now - Date.now());
      }
    };
    pull();
    const t = setInterval(pull, 1000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  const [pressed, setPressed] = useState<Record<string, { command: string; slideId?: string; at: number }>>({});
  const remote = async (screenId: string, command: string, slideId?: string) => {
    setError("");
    setPressed((p) => ({ ...p, [screenId]: { command, slideId, at: Date.now() } }));
    try {
      await api({ action: "remote", screenId, command, slideId });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const run = async (body: unknown, msg?: string) => {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const j = await api(body);
      await load();
      if (msg) setDone(msg);
      return j;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const upload = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
    if (!list.length) return setError("Choose PNG, JPEG or WebP pictures.");
    setBusy(true);
    setError("");
    setDone("");
    const warnings: string[] = [];
    try {
      // Sorted by name, so 1.jpg … 19.jpg go in the order they're numbered.
      for (const f of list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
        const body = await prepare(f);
        const r = await fetch("/api/staff/tv/upload", { method: "PUT", headers: { "Content-Type": body.type || "application/octet-stream", "X-Filename": encodeURIComponent(f.name) }, body });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(`${f.name}: ${j.error || "couldn't be added."}`);
        if (j.warning) warnings.push(`${f.name}: ${j.warning}`);
      }
      await load();
      setDone(`${list.length === 1 ? "Picture" : `${list.length} pictures`} added.${warnings.length ? " " + warnings.join(" ") : ""}`);
    } catch (e) {
      setError((e as Error).message);
      await load();
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const move = (i: number, by: number) => {
    if (!d) return;
    const ids = d.slides.map((x) => x.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setD({ ...d, slides: ids.map((id) => d.slides.find((x) => x.id === id)!) });
    run({ action: "order", ids });
  };

  const saveSettings = () => run({ action: "settings", settings: s }, "Saved. The TV picks it up within seconds (the real Hub: within a minute).");

  if (!d || !s)
    return (
      <DashboardShell title="Reception TV">
        {error ? <Notice tone="error"><p>{error}</p></Notice> : <p className="secondary">Loading…</p>}
      </DashboardShell>
    );

  const setN = (i: number, k: "value" | "label", v: string) => {
    const numbers = [...s.numbers];
    while (numbers.length <= i) numbers.push({ value: "", label: "" });
    numbers[i] = { ...numbers[i], [k]: v };
    setS({ ...s, numbers });
  };
  const setNext = (i: number, k: "label" | "typeId", v: string) => {
    const next = [...s.next];
    while (next.length <= i) next.push({ label: "", typeId: "" });
    next[i] = { ...next[i], [k]: v };
    setS({ ...s, next });
  };

  return (
    <DashboardShell title="Reception TV" lede="What the waiting-room TV shows. Changes reach the TV within a minute (in the demo, within seconds).">
      <div className="stack-5">
        {error && <Notice tone="error"><p>{error}</p></Notice>}
        {done && <Notice tone="success"><p>{done}</p></Notice>}

        <section className="tva-section" aria-labelledby="tva-screens">
          <h2 id="tva-screens">Screens and remote</h2>
          <p className="secondary">Each TV opens its own link, and gets its own remote here: Back, Pause, Next, or tap a slide to show it and hold it there (it carries on by itself after 15 minutes). Remove a screen to stop its link working.</p>
          {/* Demo: the remote reaches other tabs of this browser; production's reaches the TV from any phone or computer. */}
          <p className="tva-demo-note">
            <strong>In the demo:</strong> press <em>Open the TV in a new tab</em>, then come back here and use the remote: it works the other tab. The real Hub does this across devices, from a phone to the TV on the wall.
          </p>
          {d.screens.map((sc) => (
            <Remote
              key={sc.id}
              screen={sc}
              slides={d.slides}
              state={states[sc.id] ?? null}
              pressed={pressed[sc.id]}
              radio={s.radio.enabled ? s.radio.name : null}
              skew={clock}
              send={(c, id) => remote(sc.id, c, id)}
              remove={() => window.confirm(`Remove ${sc.name}? Its link stops working at once.`) && run({ action: "screen-revoke", id: sc.id }, `${sc.name} removed.`)}
              busy={busy}
            />
          ))}
          {newScreen && (
            <Notice tone="success" title="Screen added: open this link on the TV">
              <p className="tva-url">{newScreen.url}</p>
              <div className="row-actions">
                <button className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(newScreen.url).then(() => setDone("Link copied."), () => {})}>Copy link</button>
              </div>
              <div className="tva-qr" dangerouslySetInnerHTML={{ __html: newScreen.qr }} />
              <p className="field-hint">The link is shown once. If you lose it, remove the screen and add it again.</p>
            </Notice>
          )}
          <div className="row-actions" style={{ marginTop: 12 }}>
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={async () => {
                const j = await run({ action: "screen-add", name: d.screens.length ? `Screen ${d.screens.length + 1}` : "Reception TV" });
                if (j?.url) setNewScreen({ url: j.url, qr: renderSVG(j.url, { border: 1 }) });
              }}
            >
              Add a screen
            </button>
            <button className="btn btn-secondary" disabled={busy} onClick={() => run({ action: "reload" }, "Sent. The TV refreshes within seconds (the real Hub: within a minute).")}>Refresh the TV now</button>
          </div>
        </section>

        <section className="tva-section" aria-labelledby="tva-preview">
          <h2 id="tva-preview">Preview</h2>
          <p className="secondary">This is the TV, live. It shows only switched-on slides, and skips built-in ones with nothing to say yet.</p>
          <div className="tva-preview">
            <Display preview />
          </div>
        </section>

        <section className="tva-section" aria-labelledby="tva-slides">
          <h2 id="tva-slides">Slides</h2>
          <div
            className={`tva-drop${over ? " is-over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              upload(e.dataTransfer.files);
            }}
          >
            <p>Drop pictures here, or</p>
            <button className="btn btn-secondary" disabled={busy} onClick={() => fileRef.current?.click()}>Choose pictures</button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
            <p className="field-hint">16:9 pictures (1920×1080) fill the screen exactly. Others are cropped to fit.</p>
          </div>
          <ol className="tva-slides" style={{ marginTop: 16 }}>
            {d.slides.map((x, i) => {
              const builtIn = x.kind !== "image";
              const name = builtIn ? BUILT_IN_LABEL[x.kind as keyof typeof BUILT_IN_LABEL] : x.label || "Picture";
              const dates = [x.showFrom && `from ${x.showFrom}`, x.showUntil && `until ${x.showUntil}`].filter(Boolean).join(" ");
              return (
                <li key={x.id} className={`tva-slide${x.enabled ? "" : " is-off"}`}>
                  <Thumb x={x} />
                  <div>
                    <div className="tva-name">{name}</div>
                    <div className="tva-meta">
                      {x.enabled ? "On" : "Off"}
                      {x.seconds ? ` · ${x.seconds}s` : ""}
                      {dates ? ` · ${dates}` : ""}
                      {builtIn ? " · built in" : ""}
                    </div>
                  </div>
                  <div className="tva-acts">
                    <button className="tva-icon" aria-label={`Move ${name} up`} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
                    <button className="tva-icon" aria-label={`Move ${name} down`} disabled={busy || i === d.slides.length - 1} onClick={() => move(i, 1)}>↓</button>
                    <button className="btn btn-secondary" disabled={busy} onClick={() => run({ action: "slide", id: x.id, enabled: !x.enabled })}>{x.enabled ? "Switch off" : "Switch on"}</button>
                    <button className="link-button" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>More</button>
                  </div>
                  {open === x.id && <SlideMore slide={x} busy={busy} run={run} />}
                </li>
              );
            })}
          </ol>
        </section>

        <section className="tva-section" aria-labelledby="tva-content">
          <h2 id="tva-content">What the built-in slides say</h2>
          <div className="stack-3">
            <div className="field">
              <label htmlFor="tva-welcome">Welcome line</label>
              <input id="tva-welcome" maxLength={120} value={s.welcomeLine} onChange={(e) => setS({ ...s, welcomeLine: e.target.value })} />
            </div>

            <fieldset className="field">
              <legend>Next free appointments (up to 3)</legend>
              <p className="field-hint">The earliest time anyone offers this appointment online, from Cliniko. Times only, never a name.</p>
              {[0, 1, 2].map((i) => (
                <div className="field-row" key={i}>
                  <div className="field">
                    <label htmlFor={`tva-nl-${i}`}>Shown as</label>
                    <input id={`tva-nl-${i}`} maxLength={40} placeholder="e.g. Physiotherapy" value={s.next[i]?.label ?? ""} onChange={(e) => setNext(i, "label", e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor={`tva-nt-${i}`}>Appointment type</label>
                    <select id={`tva-nt-${i}`} value={s.next[i]?.typeId ?? ""} onChange={(e) => setNext(i, "typeId", e.target.value)}>
                      <option value="">None</option>
                      {d.types.map((t) => (
                        <option key={t.id} value={t.id}>{t.category ? `${t.category}: ` : ""}{t.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </fieldset>

            <fieldset className="field">
              <legend>Award and clinic numbers</legend>
              <p className="field-hint">Type figures you&apos;re happy for every patient to see. Leave a row empty to hide it.</p>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="tva-al">Small line</label>
                  <input id="tva-al" maxLength={80} value={s.awardLine} onChange={(e) => setS({ ...s, awardLine: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="tva-at">Headline</label>
                  <input id="tva-at" maxLength={60} value={s.awardTitle} onChange={(e) => setS({ ...s, awardTitle: e.target.value })} />
                </div>
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div className="field-row" key={i}>
                  <div className="field">
                    <label htmlFor={`tva-v-${i}`}>Figure</label>
                    <input id={`tva-v-${i}`} maxLength={10} placeholder="e.g. 13" value={s.numbers[i]?.value ?? ""} onChange={(e) => setN(i, "value", e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor={`tva-l-${i}`}>Says</label>
                    <input id={`tva-l-${i}`} maxLength={50} placeholder="e.g. specialists under one roof" value={s.numbers[i]?.label ?? ""} onChange={(e) => setN(i, "label", e.target.value)} />
                  </div>
                </div>
              ))}
            </fieldset>

            <fieldset className="field">
              <legend>Google reviews</legend>
              <p className="field-hint">Copy short ones from Google, with the reviewer&apos;s first name and initial. One shows each time round. In the demo they&apos;re made-up samples, and the TV says so.</p>
              {s.reviews.map((r, i) => (
                <div className="field-row" key={i}>
                  <div className="field" style={{ flex: 3 }}>
                    <label htmlFor={`tva-rq-${i}`}>Review ({r.quote.length}/{REVIEW_MAX})</label>
                    <textarea id={`tva-rq-${i}`} rows={2} maxLength={REVIEW_MAX} value={r.quote} onChange={(e) => setS({ ...s, reviews: s.reviews.map((x, j) => (j === i ? { ...x, quote: e.target.value } : x)) })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`tva-rn-${i}`}>Name</label>
                    <input id={`tva-rn-${i}`} maxLength={40} placeholder="e.g. Sarah K." value={r.name} onChange={(e) => setS({ ...s, reviews: s.reviews.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                  </div>
                  <div className="field">
                    <span className="field-hint">&nbsp;</span>
                    <button className="link-button" onClick={() => setS({ ...s, reviews: s.reviews.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                </div>
              ))}
              <button className="btn btn-secondary" onClick={() => setS({ ...s, reviews: [...s.reviews, { quote: "", name: "", stars: 5 }] })}>Add a review</button>
            </fieldset>

            <fieldset className="field">
              <legend>Radio</legend>
              <p className="field-hint">Plays quietly under the slides, and reconnects by itself if the stream drops. Set the TV&apos;s own volume low once; the remote turns it up or down from there. Needs Wi-Fi.</p>
              <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0 12px" }}>
                <input type="checkbox" checked={s.radio.enabled} onChange={(e) => setS({ ...s, radio: { ...s.radio, enabled: e.target.checked } })} />
                Play the radio on the TV
              </label>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="tva-rn">Station</label>
                  <input id="tva-rn" maxLength={40} value={s.radio.name} onChange={(e) => setS({ ...s, radio: { ...s.radio, name: e.target.value } })} />
                </div>
                <div className="field">
                  <label htmlFor="tva-rv">Starting volume ({s.radio.volume}%)</label>
                  <input id="tva-rv" type="range" min={0} max={100} step={5} value={s.radio.volume} onChange={(e) => setS({ ...s, radio: { ...s.radio, volume: Number(e.target.value) } })} />
                </div>
              </div>
              {/* Demo: the station is a bundled recording, so its address is shown, not edited (production: any station's https stream). */}
              <div className="field">
                <label htmlFor="tva-ru">Stream address</label>
                <input id="tva-ru" value={s.radio.url} readOnly aria-describedby="tva-ru-hint" />
                <p className="field-hint" id="tva-ru-hint">
                  In the demo, a made-up station plays three public-domain piano recordings bundled with the demo, never a real station. The real Hub takes a station&apos;s own https stream here.
                </p>
              </div>
            </fieldset>

            <fieldset className="field">
              <legend>Timing and opening hours</legend>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="tva-is">Seconds per picture</label>
                  <input id="tva-is" type="number" min={5} max={60} value={s.imageSeconds} onChange={(e) => setS({ ...s, imageSeconds: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label htmlFor="tva-ns">Seconds per built-in slide</label>
                  <input id="tva-ns" type="number" min={5} max={60} value={s.nativeSeconds} onChange={(e) => setS({ ...s, nativeSeconds: Number(e.target.value) })} />
                </div>
              </div>
              <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "12px 0" }}>
                <input type="checkbox" checked={s.blankOutsideHours} onChange={(e) => setS({ ...s, blankOutsideHours: e.target.checked })} />
                Blank screen outside opening hours
              </label>
              <div className="tva-hours">
                {DAYS.map((day) => {
                  const h = s.hours[day];
                  return (
                    <div key={day} style={{ display: "contents" }}>
                      <span>{DAY_NAME[day]}</span>
                      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="checkbox" checked={!!h} onChange={(e) => setS({ ...s, hours: { ...s.hours, [day]: e.target.checked ? { open: "09:00", close: "17:00" } : null } })} />
                        Open
                      </label>
                      <input type="time" aria-label={`${DAY_NAME[day]} opens`} disabled={!h} value={h?.open ?? ""} onChange={(e) => setS({ ...s, hours: { ...s.hours, [day]: { open: e.target.value, close: h?.close ?? "17:00" } } })} />
                      <input type="time" aria-label={`${DAY_NAME[day]} closes`} disabled={!h} value={h?.close ?? ""} onChange={(e) => setS({ ...s, hours: { ...s.hours, [day]: { open: h?.open ?? "09:00", close: e.target.value } } })} />
                    </div>
                  );
                })}
              </div>
            </fieldset>
            <div className="row-actions">
              <button className="btn btn-primary" disabled={busy} onClick={saveSettings}>Save</button>
            </div>
          </div>
        </section>

      </div>
    </DashboardShell>
  );
}

function SlideMore({ slide, busy, run }: { slide: Slide; busy: boolean; run: (b: unknown, msg?: string) => Promise<unknown> }) {
  const [f, setF] = useState({ label: slide.label, seconds: slide.seconds ? String(slide.seconds) : "", from: slide.showFrom ?? "", until: slide.showUntil ?? "" });
  const id = slide.id.slice(0, 8);
  const save = () =>
    run(
      {
        action: "slide",
        id: slide.id,
        ...(slide.kind === "image" ? { label: f.label } : {}),
        seconds: f.seconds ? Math.min(60, Math.max(5, Math.round(Number(f.seconds)))) : null,
        showFrom: f.from || null,
        showUntil: f.until || null,
      },
      "Slide saved."
    );
  return (
    <div className="tva-more">
      {slide.kind === "image" && (
        <div className="field">
          <label htmlFor={`sl-n-${id}`}>Name</label>
          <input id={`sl-n-${id}`} maxLength={60} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
        </div>
      )}
      <div className="field">
        <label htmlFor={`sl-s-${id}`}>Seconds (blank = default)</label>
        <input id={`sl-s-${id}`} type="number" min={5} max={60} value={f.seconds} onChange={(e) => setF({ ...f, seconds: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`sl-f-${id}`}>Show from</label>
        <input id={`sl-f-${id}`} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`sl-u-${id}`}>Show until</label>
        <input id={`sl-u-${id}`} type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} />
      </div>
      <button className="btn btn-primary" disabled={busy} onClick={save}>Save</button>
      {slide.kind === "image" && (
        <button className="btn btn-destructive" disabled={busy} onClick={() => window.confirm(`Delete ${slide.label || "this picture"} from the TV?`) && run({ action: "delete", id: slide.id }, "Picture deleted.")}>
          Delete picture
        </button>
      )}
    </div>
  );
}

const slideName = (x: Slide) => (x.kind === "image" ? x.label || "Picture" : BUILT_IN_LABEL[x.kind as keyof typeof BUILT_IN_LABEL]);
function Thumb({ x }: { x: Slide }) {
  return x.kind === "image" && x.imageVersion && x.img ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="tva-thumb" src={x.img ?? ""} alt="" loading="lazy" draggable={false} />
  ) : (
    <div className="tva-thumb">{slideName(x)}</div>
  );
}

/** One TV's remote: what it's showing now, Back / Pause / Next, and every slide to tap and show. */
function Remote({ screen, slides, state, pressed, radio, skew, send, remove, busy }: {
  /** The station's name when the radio is switched on in settings, else null (no radio buttons). */
  radio: string | null;
  screen: Screen;
  slides: Slide[];
  state: ScreenState | null;
  /** The last button pressed here, shown straight away until the TV confirms (within a second or so). */
  pressed?: { command: string; slideId?: string; at: number };
  skew: number;
  send: (command: string, slideId?: string) => void;
  remove: () => void;
  busy: boolean;
}) {
  const online = !!state && Date.now() + skew - state.at < 45_000;
  const on = slides.filter((x) => x.enabled);
  // Until the TV reports back, show what was just pressed.
  const fresh = pressed && Date.now() - pressed.at < 2500 && (!state || state.at < pressed.at + skew);
  const reported = online ? on.findIndex((x) => x.id === state!.slideId) : -1;
  const guessIdx = !fresh || !online ? reported : pressed!.command === "show" ? on.findIndex((x) => x.id === pressed!.slideId) : pressed!.command === "next" && reported >= 0 ? (reported + 1) % on.length : pressed!.command === "prev" && reported >= 0 ? (reported - 1 + on.length) % on.length : reported;
  const nowSlide = guessIdx >= 0 ? on[guessIdx] : undefined;
  const isPaused = fresh && (pressed!.command === "pause" || pressed!.command === "show") ? true : fresh && pressed!.command === "play" ? false : !!state?.paused;
  return (
    <div className="tvr" style={{ marginBottom: 12 }}>
      <div className="tvr-head">
        <div>
          <div className="tva-name">{screen.name}</div>
          <div className="tva-meta">
            <span className={`tvr-dot${online ? " is-on" : ""}`} aria-hidden="true" />
            {online ? (isPaused ? "On, paused" : "On, playing") : screen.lastSeenAt ? `Not connected · last seen ${when(screen.lastSeenAt)}` : "Not opened yet"}
          </div>
        </div>
        <button className="link-button" disabled={busy} onClick={remove}>Remove screen</button>
      </div>
      {/* Demo only: the TV is another tab of this browser (production: the link opened in the TV's own browser). */}
      {screen.demoKey && (
        <div className="tvr-open">
          <a className="btn btn-secondary" href={`/tv?k=${screen.demoKey}`} target="_blank" rel="noopener">
            Open the TV in a new tab <span aria-hidden="true">↗</span>
          </a>
          <span className="tva-meta">Click Start display there (or press Enter: the TV remote&apos;s OK).</span>
        </div>
      )}
      <div className="tvr-now">
        {nowSlide ? <Thumb x={nowSlide} /> : <div className="tva-thumb">{online ? "…" : "Off"}</div>}
        <div>
          <div className="tva-meta">Showing now</div>
          <div className="tva-name">{nowSlide ? slideName(nowSlide) : online ? "Starting…" : "The TV isn't connected"}</div>
        </div>
      </div>
      <div className="tvr-pad" role="group" aria-label={`Remote for ${screen.name}`}>
        <button className="btn btn-secondary" disabled={!online} onClick={() => send("prev")} aria-label="Back one slide">◀ Back</button>
        {isPaused && online ? (
          <button className="btn btn-primary" onClick={() => send("play")}>▶ Play</button>
        ) : (
          <button className="btn btn-primary" disabled={!online} onClick={() => send("pause")}>❚❚ Pause</button>
        )}
        <button className="btn btn-secondary" disabled={!online} onClick={() => send("next")} aria-label="Forward one slide">Next ▶</button>
      </div>
      {radio && (
        <div className="tvr-radio">
          <div>
            <div className="tva-meta">Radio</div>
            <div className="tva-name">
              {!online
                ? "—"
                : state?.radio === "playing"
                  ? `♪ ${radio}${typeof state.volume === "number" ? ` · ${state.volume}%` : ""}`
                  : state?.radio === "loading"
                    ? "Connecting…"
                    : state?.radio === "blocked"
                      ? "Press OK on the TV's remote once to allow sound"
                      : "Off"}
            </div>
          </div>
          <div className="tvr-radio-pad" role="group" aria-label="Radio">
            <button className="btn btn-secondary" disabled={!online} onClick={() => send("vol-down")} aria-label="Volume down">−</button>
            {state?.radio === "playing" || state?.radio === "loading" ? (
              <button className="btn btn-secondary" disabled={!online} onClick={() => send("radio-off")}>Radio off</button>
            ) : (
              <button className="btn btn-primary" disabled={!online} onClick={() => send("radio-on")}>Radio on</button>
            )}
            <button className="btn btn-secondary" disabled={!online} onClick={() => send("vol-up")} aria-label="Volume up">+</button>
          </div>
        </div>
      )}
      <div>
        <div className="tva-meta" style={{ marginBottom: 6 }}>Tap a slide to show it now (it holds there until you press Play)</div>
        <div className="tvr-strip">
          {on.map((x) => (
            <button key={x.id} className={`tvr-tile${nowSlide?.id === x.id ? " is-now" : ""}`} disabled={!online} onClick={() => send("show", x.id)} aria-label={`Show ${slideName(x)}`}>
              <Thumb x={x} />
              <span>{slideName(x)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
