/**
 * Draws the stock shop's pictures (public/stock/*.webp): studio-style 3D renders of each made-up supply, built from
 * simple shapes in scene.js (no textures, text, brands or logos), all with the same backdrop, lighting and crop.
 * They stand in for real photos: see CREDITS.md for how to swap in a free-licence photo under the same name.
 *
 *   npm i --no-save three@0.170.0
 *   node scripts/stock-renders/render.mjs            # every picture
 *   node scripts/stock-renders/render.mjs ball mask  # just these
 *
 * Renders at 1024px in headless Chromium (WebGL), then scales to 800px and saves WebP.
 */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const OUT = join(ROOT, "public", "stock");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const TYPES = { ".html": "text/html", ".js": "text/javascript" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  const file = path.startsWith("/node_modules/three/") ? join(ROOT, path) : join(HERE, path);
  try {
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(`${base}/scene.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
await mkdir(OUT, { recursive: true });
const items = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => window.ITEMS);
for (const name of items) {
  const webp = await page.evaluate(async (n) => {
    const img = new Image();
    img.src = await window.renderItem(n);
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 800;
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, 800, 800);
    return c.toDataURL("image/webp", 0.82);
  }, name);
  const bytes = Buffer.from(webp.split(",")[1], "base64");
  await writeFile(join(OUT, `${name}.webp`), bytes);
  console.log(`  public/stock/${name}.webp  ${(bytes.length / 1024).toFixed(0)} KB`);
}
await browser.close();
server.close();
