/**
 * The reception TV through the demo server's API (demo/server/routes/tv.ts), and the stock shop's December changes
 * (delete and Restore, upload a picture): who may do what, what the TV's feed may carry, and the remote between tabs.
 */
import { afterEach, describe, expect, test } from "vitest";
import type { Db } from "@/demo/server/db";
import { dispatch, NOT_FOUND } from "@/demo/server/router";
import { seedDb } from "@/demo/server/seed";
import { resetDemoRole, setDemoRole, type DemoRole } from "@/demo/roles";
import { currentFeatures, resetFeatures, setFeatures } from "@/demo/features";
import { DEMO_STATION, FEED_KEYS, SEED_ORDER } from "@/core/tv";
import { clearKv } from "@/demo/server/kv";
import type { Upload } from "@/demo/server/upload";
import "@/demo/server/routes";

const NOW = Date.parse("2026-12-04T15:30:00Z"); // Fri 4 Dec, 15:30 in Dublin

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function call(db: Db, method: string, path: string, body?: unknown, now = NOW): { status: number; json: any } {
  const res = dispatch(db, now, method, new URL(path, "http://demo.local"), body);
  if (!res) throw new Error(`no route for ${method} ${path}`);
  return { status: res.status ?? 200, json: res.json };
}
const as = (role: DemoRole) => setDemoRole(role);
const turn = (key: string, state: "off" | "trying" | "on") => setFeatures({ ...currentFeatures(), [key]: { state } });
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0, 0, 0, 0, 0, 0, 0, 0];
const upload = (head = PNG, o: Partial<Upload> = {}): Upload => ({ upload: true, name: "Open evening.png", type: "image/png", size: 200_000, head, dataUrl: "data:image/jpeg;base64,AAAA", srcWidth: 1920, srcHeight: 1080, ...o });
const keyOf = (db: Db) => call(db, "GET", "/api/staff/tv").json.screens[0].demoKey as string;
afterEach(() => {
  resetDemoRole();
  resetFeatures();
  clearKv();
});

describe("Clinic › Reception TV", () => {
  test("owners see the slides in the starting order, one screen with its link, and the radio off", () => {
    const db = seedDb(NOW);
    const r = call(db, "GET", "/api/staff/tv");
    expect(r.status).toBe(200);
    expect(r.json.slides).toHaveLength(SEED_ORDER.length);
    expect(r.json.slides.map((s: { kind: string }) => s.kind)).toEqual(SEED_ORDER.map((k) => (/^\d+$/.test(k) ? "image" : k)));
    expect(r.json.screens).toHaveLength(1);
    expect(r.json.screens[0].demoKey).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(r.json.settings.radio).toMatchObject({ enabled: false, url: DEMO_STATION.url });
  });

  test("on Trying it's owners only: reception and therapists get a 404, and so does everyone with the switch off", () => {
    const db = seedDb(NOW);
    for (const role of ["admin", "therapist"] as const) {
      as(role);
      expect(call(db, "GET", "/api/staff/tv")).toEqual({ status: 404, json: { error: NOT_FOUND } });
      expect(call(db, "GET", "/api/tv/feed?preview=1").status).toBe(404);
    }
    as("owner");
    turn("reception-tv", "off");
    expect(call(db, "GET", "/api/staff/tv").status).toBe(404);
    expect(call(db, "GET", "/api/tv/feed?preview=1").status).toBe(404);
  });

  test("the TV reads its feed with its own key; a wrong key is told the screen isn't set up", () => {
    const db = seedDb(NOW);
    const key = keyOf(db);
    resetDemoRole();
    as("therapist"); // the TV isn't signed in as anyone: the key is enough
    expect(call(db, "GET", `/api/tv/feed?k=${key}`).status).toBe(200);
    expect(call(db, "GET", `/api/tv/feed?k=${"x".repeat(32)}`)).toEqual({ status: 401, json: { error: "This screen isn't set up." } });
    expect(call(db, "GET", "/api/tv/feed").status).toBe(401);
  });

  test("the feed carries only whitelisted keys, and nothing about patients, payments or the diary", () => {
    const db = seedDb(NOW);
    const f = call(db, "GET", `/api/tv/feed?k=${keyOf(db)}`).json;
    const only = (o: object, keys: readonly string[]) => expect(Object.keys(o).filter((k) => !keys.includes(k))).toEqual([]);
    only(f, FEED_KEYS.feed);
    f.slides.forEach((s: object) => only(s, FEED_KEYS.slide));
    f.next.forEach((n: object) => only(n, FEED_KEYS.next));
    f.reviews.forEach((r: object) => only(r, FEED_KEYS.review));
    const text = JSON.stringify(f);
    for (const p of db.patients) {
      expect(text).not.toContain(p.email);
      expect(text).not.toContain(`${p.first_name} ${p.last_name}`);
    }
    expect(text).not.toMatch(/acct_|pi_|€|@/);
    // Next free comes from the demo diary, as a label and a time.
    expect(f.next.length).toBeGreaterThan(0);
  });

  test("the remote: a command reaches the TV, and the TV says what it's showing", () => {
    const db = seedDb(NOW);
    const key = keyOf(db);
    const screenId = call(db, "GET", "/api/staff/tv").json.screens[0].id;
    expect(call(db, "GET", `/api/tv/remote?k=${key}`).json).toMatchObject({ seq: 0, wait: 15_000 });
    // The dashboard's remote is open: the TV is woken and asks every 0.6 seconds.
    call(db, "GET", "/api/staff/tv?states=1");
    expect(call(db, "POST", "/api/staff/tv", { action: "remote", screenId, command: "next" }).status).toBe(200);
    const cmd = call(db, "GET", `/api/tv/remote?k=${key}&at=w&paused=0&radio=off&vol=40`).json;
    expect(cmd).toMatchObject({ action: "next", wait: 600 });
    expect(cmd.seq).toBeGreaterThan(0);
    const states = call(db, "GET", "/api/staff/tv?states=1").json.states;
    expect(states[screenId]).toMatchObject({ slideId: "w", paused: false, radio: "off" });
    expect(call(db, "POST", "/api/staff/tv", { action: "remote", screenId, command: "explode" }).status).toBe(400);
  });

  test("a removed screen's link stops working", () => {
    const db = seedDb(NOW);
    const key = keyOf(db);
    const screenId = call(db, "GET", "/api/staff/tv").json.screens[0].id;
    call(db, "POST", "/api/staff/tv", { action: "screen-revoke", id: screenId });
    expect(call(db, "GET", `/api/tv/feed?k=${key}`).status).toBe(401);
    const added = call(db, "POST", "/api/staff/tv", { action: "screen-add", name: "Upstairs" }).json;
    expect(added.url).toMatch(/\/tv\?k=[A-Za-z0-9_-]{32}$/);
  });

  test("the radio only ever plays the bundled recording", () => {
    const db = seedDb(NOW);
    const settings = call(db, "GET", "/api/staff/tv").json.settings;
    const r = call(db, "POST", "/api/staff/tv", { action: "settings", settings: { ...settings, radio: { enabled: true, volume: 30, url: "https://radio.example/live.mp3" } } });
    expect(r.json.settings.radio).toEqual({ enabled: true, volume: 30, name: DEMO_STATION.name, url: DEMO_STATION.url });
    expect(call(db, "GET", `/api/tv/feed?k=${keyOf(db)}`).json.radio).toEqual({ name: DEMO_STATION.name, url: DEMO_STATION.url, volume: 30 });
  });

  test("uploads: pictures by their first bytes, up to six of your own in the browser", () => {
    const db = seedDb(NOW);
    expect(call(db, "PUT", "/api/staff/tv/upload", upload(PDF)).status).toBe(415);
    expect(call(db, "PUT", "/api/staff/tv/upload", upload(PNG, { size: 16 * 1024 * 1024 })).status).toBe(413);
    expect(call(db, "PUT", "/api/staff/tv/upload", upload(PNG, { srcWidth: 800, srcHeight: 800 })).json.warning).toMatch(/16:9/);
    for (let i = 0; i < 5; i++) expect(call(db, "PUT", "/api/staff/tv/upload", upload()).status).toBe(200);
    expect(call(db, "PUT", "/api/staff/tv/upload", upload()).status).toBe(409);
    as("admin");
    expect(call(db, "PUT", "/api/staff/tv/upload", upload()).status).toBe(404);
  });
});

describe("stock shop: delete, Restore and upload a picture", () => {
  test("a deleted item leaves the lists, takes no flags, and only owners see its page, with Restore", () => {
    const db = seedDb(NOW);
    const count = () => call(db, "GET", "/api/staff/stock").json.items.length;
    const before = count();
    expect(call(db, "DELETE", "/api/staff/stock/st05").json).toMatchObject({ ok: true, name: "Fitted couch cover, teal" });
    expect(count()).toBe(before - 1);
    expect(call(db, "GET", "/api/staff/stock/st05").json.item.deleted).toMatchObject({ by: "Ruth Doyle" });
    expect(call(db, "POST", "/api/staff/stock/flag", { itemId: "st05", kind: "low_tap" }).status).toBe(404);
    turn("stock-shop", "on");
    as("admin");
    expect(call(db, "GET", "/api/staff/stock/st05").status).toBe(410);
    expect(call(db, "POST", "/api/staff/stock/st05/restore").status).toBe(403);
    as("owner");
    expect(call(db, "POST", "/api/staff/stock/st05/restore").status).toBe(200);
    expect(count()).toBe(before);
    expect(db.audit.map((a) => a.action)).toEqual(expect.arrayContaining(["stock_item.deleted", "stock_item.restored"]));
  });

  test("upload a picture: PNG, JPEG or WebP by its first bytes, up to 5 MB, credited to who uploaded it; owners only", () => {
    const db = seedDb(NOW);
    expect(call(db, "PUT", "/api/staff/stock/st01/image", upload(PDF)).status).toBe(415);
    expect(call(db, "PUT", "/api/staff/stock/st01/image", upload(PNG, { size: 6 * 1024 * 1024 })).status).toBe(413);
    expect(call(db, "PUT", "/api/staff/stock/st01/image", upload()).status).toBe(200);
    const item = call(db, "GET", "/api/staff/stock/st01").json.item;
    expect(item).toMatchObject({ hasImage: true, imageCredit: "Uploaded by Ruth Doyle" });
    expect(item.imageUrl).toMatch(/^data:image\//);
    turn("stock-shop", "on");
    as("therapist");
    expect(call(db, "PUT", "/api/staff/stock/st01/image", upload()).status).toBe(403);
  });
});
