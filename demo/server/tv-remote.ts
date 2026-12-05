/**
 * The reception TV's remote (Clinic › Reception TV › Screens): owners press Back, Pause, Next or "Show" in the
 * dashboard; the TV asks for the latest command every few seconds and says what it's showing. Production's
 * lib/tv-remote.ts, over the demo's pretend Redis (./kv.ts), which reaches this browser's other tabs instead of every
 * device: open the TV in a new tab and the dashboard's remote works it, as a phone works the real one.
 */
import { kv } from "./kv";
import { KEY_PATTERN } from "@/core/tv";
import type { Db } from "./db";
import { screenForKey } from "./tv";

export const REMOTE_COMMANDS = ["next", "prev", "pause", "play", "show", "radio-on", "radio-off", "vol-up", "vol-down"] as const;
export type RemoteCommand = (typeof REMOTE_COMMANDS)[number];
export const isRemoteCommand = (v: unknown): v is RemoteCommand => typeof v === "string" && (REMOTE_COMMANDS as readonly string[]).includes(v);
export type Command = { seq: number; action: RemoteCommand; slideId?: string };
/** `radio`: playing · off · blocked (the TV's browser needs one OK press before it may play sound). */
export type RadioState = "playing" | "off" | "blocked" | "loading";
export type ScreenState = { slideId: string | null; paused: boolean; at: number; radio?: RadioState; volume?: number };

const SLIDE_ID = /^[A-Za-z0-9-]{1,64}$/;
const cmdKey = (id: string) => `tv:remote:cmd:${id}`;
/** Set while someone has the remote open: TVs then ask every 0.6s instead of every 15s. */
const AWAKE_KEY = "tv:remote:awake";
export const FAST_MS = 600;
export const IDLE_MS = 15_000;
const stateKey = (id: string) => `tv:remote:state:${id}`;
/** Demo: when each screen last asked, kept with the remote's other short-lived values (production marks it in Postgres). */
export const seenKey = (id: string) => `tv:remote:seen:${id}`;

/** A screen's id from its key. Production remembers it in Redis for 2 minutes; the demo's lookup is already in memory. */
export function screenIdForKey(db: Db, key: string | null): string | null {
  if (!key || !KEY_PATTERN.test(key)) return null;
  return screenForKey(db, key)?.id ?? null;
}

let lastSeq = 0;
export function sendCommand(screenId: string, action: RemoteCommand, slideId?: string): Command {
  // Always moving forward, even for two presses in the same millisecond.
  const seq = (lastSeq = Math.max(Date.now(), lastSeq + 1));
  const cmd: Command = { seq, action, ...(action === "show" && slideId && SLIDE_ID.test(slideId) ? { slideId } : {}) };
  kv.set(cmdKey(screenId), cmd, { ex: 3600 });
  wakeScreens();
  return cmd;
}

/** The latest command and whether someone has the remote open. */
export function latestCommand(screenId: string): { cmd: Command | null; awake: boolean } {
  const [cmd, awake] = kv.mget<[Command | null, number | null]>(cmdKey(screenId), AWAKE_KEY);
  return { cmd: cmd ?? null, awake: !!awake };
}

/** The remote is open on someone's phone or computer (here: a dashboard tab): wake every TV up for the next 20 seconds. */
export function wakeScreens() {
  kv.set(AWAKE_KEY, 1, { ex: 20 });
}

const RADIO_STATES: RadioState[] = ["playing", "off", "blocked", "loading"];
export function reportState(screenId: string, slideId: string | null, paused: boolean, radio?: string | null, volume?: string | null) {
  const vol = Number(volume);
  const s: ScreenState = {
    slideId: slideId && SLIDE_ID.test(slideId) ? slideId : null,
    paused,
    at: Date.now(),
    ...(radio && (RADIO_STATES as string[]).includes(radio) ? { radio: radio as RadioState } : {}),
    ...(volume && Number.isFinite(vol) ? { volume: Math.max(0, Math.min(100, Math.round(vol))) } : {}),
  };
  kv.set(stateKey(screenId), s, { ex: 600 });
}

export function screenStates(ids: string[]): Record<string, ScreenState | null> {
  if (!ids.length) return {};
  const vals = kv.mget<(ScreenState | null)[]>(...ids.map(stateKey));
  return Object.fromEntries(ids.map((id, i) => [id, vals[i] ?? null]));
}

/** Tests: the sequence starts again. */
export function resetRemote() {
  lastSeq = 0;
}
