const { chromium } = require("playwright");
const fs = require("fs");
/**
 * Draws the reception TV's six built-in picture slides (public/tv-slides/1.jpg to 6.jpg): a navy panel with the headline,
 * and a free photo (CC0, see CREDITS.md) on the right, 1920 x 1080 JPEG.
 * Usage: download the six photos named in CREDITS.md into a folder as physio.webp, massage.webp, kids.webp, couple.webp,
 * runner.webp and cycling.webp, then: node scripts/tv-slides/make.cjs <that folder>
 */
const path = require("path");
const dir = path.resolve(process.argv[2] || ".");
const outDir = path.resolve(__dirname, "../../public/tv-slides");
fs.copyFileSync(path.resolve(__dirname, "../../public/northbank-wordmark-dark.svg"), `${dir}/northbank-wordmark-dark.svg`);
const S = [
  ["physio", "Back to running", "Rehab that gets you back to the miles you love.", "50% 100%"],
  ["massage", "Sports massage", "Loosen up after training, or before the big day.", "40% 50%"],
  ["kids", "Pediatric physio", "Gentle, playful physio for children and teens.", "60% 60%"],
  ["couple", "Keep moving", "Strength and balance classes for every age.", "45% 55%"],
  ["runner", "Stretch it out", "Ask your therapist for a plan to take home.", "30% 50%"],
  ["cycling", "Book online", "Any hour, on your phone, in under a minute.", "55% 45%"],
];
const html = (p, h, line, pos) => `<!doctype html><html><head><style>
@font-face { font-family: I; src: url(file:///usr/share/fonts/opentype/inter/Inter-Bold.otf); font-weight: 700; }
@font-face { font-family: I; src: url(file:///usr/share/fonts/opentype/inter/Inter-Regular.otf); font-weight: 400; }
html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#0F2235;font-family:I}
.ph{position:absolute;right:0;top:0;width:1000px;height:1080px;background:url(${p}.webp) ${pos}/cover no-repeat}
.ph::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0F2235 0,rgba(15,34,53,0) 160px)}
.tx{position:absolute;left:120px;top:0;bottom:0;width:720px;display:flex;flex-direction:column;justify-content:center}
.bar{width:96px;height:10px;border-radius:5px;background:#1FB6CF;margin-bottom:48px}
h1{margin:0;color:#fff;font-size:104px;line-height:1.02;letter-spacing:-2px;font-weight:700}
p{margin:36px 0 0;color:#A9B8CB;font-size:46px;line-height:1.3;font-weight:400;max-width:700px}
img{position:absolute;left:120px;bottom:96px;width:260px}
</style></head><body><div class="ph"></div><div class="tx"><div class="bar"></div><h1>${h}</h1><p>${line}</p></div><img src="northbank-wordmark-dark.svg"></body></html>`;
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  for (let i = 0; i < S.length; i++) {
    const f = `${dir}/slide-${i + 1}.html`;
    fs.writeFileSync(f, html(...S[i]));
    await pg.goto("file://" + f);
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: `${outDir}/${i + 1}.jpg`, type: "jpeg", quality: 82 });
  }
  await b.close();
})();
