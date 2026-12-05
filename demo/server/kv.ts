/**
 * Demo only: the pretend server's Redis, for the reception TV's remote (demo/server/tv-remote.ts). Production keeps the
 * remote's commands and each TV's "showing now" in Redis (lib/kv.ts), where every TV and every phone can reach them.
 * Here they're kept in memory and shared between this browser's tabs with a BroadcastChannel, so the dashboard in one
 * tab works the TV opened in another, through the same routes as production.
 *
 * Like Redis with `ex`, every value expires; nothing is written to local storage. A tab opened later starts empty and
 * hears every value set from then on (the dashboard's remote sets its "awake" flag every second, and each TV reports
 * what it's showing every few seconds, so a new tab catches up within a second or two).
 */
type Entry = { value: unknown; until: number };
type Message = { key: string; value: unknown; until: number };

const store = new Map<string, Entry>();
const CHANNEL = "northbank-demo-kv";
let channel: BroadcastChannel | null = null;
const listeners = new Set<(key: string) => void>();

if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e: MessageEvent<Message>) => {
    const m = e.data;
    if (!m || typeof m.key !== "string") return;
    store.set(m.key, { value: m.value, until: m.until });
    listeners.forEach((l) => l(m.key));
    // The TV (components/tv/Display.tsx) listens for this, to ask for a new remote command at once.
    window.dispatchEvent(new CustomEvent("demo-kv", { detail: m.key }));
  };
}

const live = (key: string): unknown => {
  const e = store.get(key);
  if (!e) return null;
  if (e.until <= Date.now()) {
    store.delete(key);
    return null;
  }
  return e.value;
};

export const kv = {
  get<T>(key: string): T | null {
    return live(key) as T | null;
  },
  mget<T extends unknown[]>(...keys: string[]): T {
    return keys.map(live) as T;
  },
  /** Set for `ex` seconds, here and in this browser's other tabs. */
  set(key: string, value: unknown, opts: { ex: number }) {
    const until = Date.now() + opts.ex * 1000;
    store.set(key, { value, until });
    channel?.postMessage({ key, value, until } satisfies Message);
    listeners.forEach((l) => l(key));
  },
};

/** Called when any key changes, here or in another tab (the TV uses it to ask for a new command at once). */
export function onKv(l: (key: string) => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tests: start empty. */
export function clearKv() {
  store.clear();
}
