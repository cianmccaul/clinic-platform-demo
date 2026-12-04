// Studio-style renders of the demo stock shop's supplies (scripts/stock-renders/render.mjs): one seamless light backdrop,
// studio environment lighting, a soft key light with real shadows and one fixed camera, so every picture has the same
// look and crop. Every model is built from simple shapes here: no textures, text, brands or logos.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const SIZE = 1024;
const BACKDROP = 0xf4f2ee;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
document.body.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ------------------------------------------------------------------ helpers
const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, metalness: 0, ...o });
const mesh = (geo, m, cast = true) => {
  const x = new THREE.Mesh(geo, m);
  x.castShadow = cast;
  x.receiveShadow = true;
  return x;
};
const group = (...kids) => {
  const g = new THREE.Group();
  kids.forEach((k) => g.add(k));
  return g;
};
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};
const rbox = (w, h, d, r = 0.06, seg = 5) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** A ring (a roll of tape, a bandage, a paper roll) standing on its end: rounded outer edges. */
function ringGeo(rOut, rIn, h, bevel = 0.03) {
  const b = Math.min(bevel, (rOut - rIn) / 3, h / 3);
  const pts = [];
  const arc = (cx, cy, a0, a1, r) => {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + ((a1 - a0) * i) / 6;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  arc(rIn + b, b, Math.PI, 1.5 * Math.PI, b);
  arc(rOut - b, b, 1.5 * Math.PI, 2 * Math.PI, b);
  arc(rOut - b, h - b, 0, 0.5 * Math.PI, b);
  arc(rIn + b, h - b, 0.5 * Math.PI, Math.PI, b);
  pts.push(pts[0]);
  return lathe(pts, 128);
}

/** A flat ribbon (an exercise band's tail, a sheet of paper) along a curve, with a width and a little thickness. */
function ribbonGeo(curvePts, width, thick = 0.012, steps = 160, up = new THREE.Vector3(0, 1, 0)) {
  const curve = new THREE.CatmullRomCurve3(curvePts.map((p) => new THREE.Vector3(...p)));
  const shape = new THREE.Shape();
  shape.moveTo(-thick / 2, -width / 2);
  shape.lineTo(thick / 2, -width / 2);
  shape.lineTo(thick / 2, width / 2);
  shape.lineTo(-thick / 2, width / 2);
  return new THREE.ExtrudeGeometry(shape, { steps, extrudePath: curve, bevelEnabled: false });
}

/** A label wrapped round a bottle: a colour band and grey bars that read as print, never words or a logo. */
function labelTex(band, accent = "#cfd6de") {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#fbfaf7";
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = band;
  g.fillRect(0, 0, 1024, 120);
  g.fillRect(0, 470, 1024, 42);
  // Print on the front only (the middle of the wrap).
  g.fillStyle = band;
  roundRect(g, 380, 175, 260, 38, 19);
  g.fillStyle = accent;
  roundRect(g, 380, 245, 220, 18, 9);
  roundRect(g, 380, 280, 260, 18, 9);
  roundRect(g, 380, 315, 180, 18, 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
/** A label band: an open cylinder just outside the body. */
const label = (r, y0, h, band, start = -Math.PI * 0.75) =>
  at(mesh(new THREE.CylinderGeometry(r, r, h, 96, 1, true, start, Math.PI * 1.5), mat(0xffffff, { map: labelTex(band), roughness: 0.4, side: THREE.DoubleSide })), 0, y0 + h / 2, 0);

/** Soft wobble on a mesh's vertices (fabric, putty, a glove), deterministic. */
function wobble(geo, amt = 0.03, freq = 6, seed = 1) {
  const g = mergeVertices(geo.index ? geo : geo.toNonIndexed());
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * freq + seed) * Math.cos(y * freq * 1.3 + seed * 2) * Math.sin(z * freq * 0.9 + seed * 3);
    const len = Math.hypot(x, y, z) || 1;
    p.setXYZ(i, x + (x / len) * n * amt, y + (y / len) * n * amt, z + (z / len) * n * amt);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ the supplies
const CARD = 0xc79a62;
const fabric = (c) => mat(c, { roughness: 0.92, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff) });
const plastic = (c, o = {}) => mat(c, { roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3, ...o });
const rubber = (c) => mat(c, { roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.6 });

function tapeRoll(color, rOut, rIn, h, o = {}) {
  const tape = mesh(ringGeo(rOut, rIn + 0.03, h, 0.012), o.material ?? fabric(color));
  const core = mesh(ringGeo(rIn + 0.035, rIn, h, 0.005), mat(CARD, { roughness: 0.85 }));
  return group(tape, core);
}
function folded(w, h, d, color, n, gap = 0.012, o = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const b = mesh(wobble(rbox(w, h, d, h * 0.48, 6), 0.006, 9, i + 1), o.material ?? fabric(color));
    at(b, (i % 2 ? 0.03 : -0.02) * (o.jitter ?? 1), h / 2 + i * (h + gap), (i % 2 ? -0.02 : 0.02) * (o.jitter ?? 1), 0, (i - n / 2) * 0.04 * (o.jitter ?? 1));
    g.add(b);
  }
  return g;
}
function pumpBottle(body, pump, r, h, o = {}) {
  const shoulder = h * 0.84;
  const prof = [[0, 0], [r * 0.96, 0], [r, 0.03], [r, shoulder], [r * 0.92, shoulder + h * 0.06], [r * 0.45, shoulder + h * 0.12], [r * 0.32, shoulder + h * 0.14], [r * 0.32, h], [0, h]];
  const b = mesh(lathe(prof), o.bodyMat ?? plastic(body));
  const collar = at(mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.36, h * 0.07, 48), plastic(pump)), 0, h + h * 0.03, 0);
  const stem = at(mesh(new THREE.CylinderGeometry(r * 0.1, r * 0.1, h * 0.12, 24), plastic(pump)), 0, h + h * 0.12, 0);
  const head = at(mesh(rbox(r * 0.42, h * 0.07, r * 0.42, 0.03), plastic(pump)), 0, h + h * 0.2, 0);
  const spout = at(mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.07, r * 0.75, 20), plastic(pump)), r * 0.42, h + h * 0.205, 0, 0, 0, Math.PI / 2 - 0.08);
  const g = group(b, collar, stem, head, spout);
  if (o.label) g.add(label(r + 0.004, h * 0.18, h * 0.5, o.label));
  return g;
}
function gloveBox(color) {
  const box = mesh(rbox(1.5, 0.62, 0.8, 0.04), plastic(0xf7f8fa, { roughness: 0.5, clearcoat: 0 }));
  at(box, 0, 0.31, 0);
  const band = at(mesh(rbox(1.505, 0.2, 0.805, 0.02), mat(color, { roughness: 0.5 })), 0, 0.12, 0);
  const slot = at(mesh(new THREE.CircleGeometry(1, 64), mat(0x2a2f36, { roughness: 0.9 })), 0, 0.621, 0, -Math.PI / 2);
  slot.scale.set(0.46, 0.2, 1);
  // A glove pulled half out of the slot and flopped over the box: a soft cuff, a flattened palm, fingers over the edge.
  const gm = mat(color, { roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.45, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) });
  const glove = new THREE.Group();
  const cuff = mesh(wobble(new THREE.SphereGeometry(0.22, 48, 32), 0.03, 7, 2), gm);
  cuff.scale.set(1.1, 0.55, 0.6);
  at(cuff, -0.05, 0.66, -0.02);
  const palm = mesh(wobble(new THREE.SphereGeometry(0.26, 48, 32), 0.018, 8, 3), gm);
  palm.scale.set(1, 0.3, 0.85);
  at(palm, 0.05, 0.665, 0.16, 0, 0, 0);
  glove.add(cuff, palm);
  // Fingers: lying on the lid towards the front, then bending down over the front edge.
  const finger = (x, len, droop) => {
    const f = new THREE.Group();
    const a1 = at(mesh(new THREE.CapsuleGeometry(0.05, len, 8, 24), gm), 0, 0, len / 2, Math.PI / 2, 0, 0);
    const a2 = at(mesh(new THREE.CapsuleGeometry(0.048, droop, 8, 24), gm), 0, -droop / 2 + 0.01, len + 0.02, 0.25, 0, 0);
    f.add(a1, a2);
    return at(f, x, 0.665, 0.32);
  };
  glove.add(finger(-0.12, 0.08, 0.16), finger(-0.03, 0.1, 0.2), finger(0.07, 0.1, 0.19), finger(0.16, 0.07, 0.13));
  const thumb = at(mesh(new THREE.CapsuleGeometry(0.055, 0.2, 8, 24), gm), 0.3, 0.665, 0.12, Math.PI / 2, 0.9, 0);
  glove.add(thumb);
  glove.rotation.y = -0.15;
  return group(box, band, slot, glove);
}
function pouch(color, accent) {
  const g = new THREE.Group();
  const body = mesh(wobble(rbox(1.3, 0.2, 0.85, 0.095, 8), 0.012, 5, 4), plastic(color, { roughness: 0.28, clearcoat: 0.8 }));
  at(body, 0, 0.1, 0);
  const seamA = at(mesh(rbox(0.06, 0.03, 0.86, 0.012), plastic(color, { roughness: 0.3 })), -0.66, 0.1, 0);
  const seamB = at(mesh(rbox(0.06, 0.03, 0.86, 0.012), plastic(color, { roughness: 0.3 })), 0.66, 0.1, 0);
  const band = at(mesh(rbox(0.42, 0.012, 0.86, 0.005), plastic(accent, { roughness: 0.3, clearcoat: 0.8 })), -0.28, 0.199, 0);
  const dot = at(mesh(new THREE.CircleGeometry(0.08, 40), plastic(accent)), 0.25, 0.202, 0.02, -Math.PI / 2);
  g.add(body, seamA, seamB, band, dot);
  return g;
}
function exerciseBand(color) {
  const roll = tapeRoll(color, 0.46, 0.2, 0.52, { material: rubber(color) });
  roll.children[1].visible = false;
  // The tail, unrolled across the backdrop in a loose S.
  const tail = mesh(
    ribbonGeo([[0.42, 0.26, 0.05], [0.62, 0.1, 0.3], [0.7, 0.012, 0.6], [0.35, 0.012, 0.85], [-0.2, 0.012, 0.8], [-0.6, 0.012, 0.95]], 0.5, 0.014, 200, new THREE.Vector3(0, 0, 1)),
    rubber(color),
  );
  // The ribbon's width lies flat (extrude's normal is sideways): turn its cross-section so the band lies on the floor.
  return group(at(roll, -0.15, 0, -0.1), tail);
}

const M = {
  "couch-roll": () => {
    const paper = mat(0xf7f5ef, { roughness: 0.95 });
    const roll = at(group(mesh(ringGeo(0.5, 0.17, 1.6, 0.02), paper), mesh(ringGeo(0.17, 0.13, 1.6, 0.008), mat(CARD, { roughness: 0.9 }))), 0.8, 0.5, 0, 0, 0, Math.PI / 2);
    roll.rotation.order = "YXZ";
    roll.rotation.y = -0.55;
    const sheet = at(mesh(rbox(1.58, 0.008, 0.9, 0.003), paper), -0.118, 0.004, -0.034, 0, -0.55, 0);
    return group(roll, sheet);
  },
  pillow: () => folded(1.4, 0.16, 0.95, 0xdbe9f6, 3, 0.01),
  towel: () => folded(1.3, 0.2, 0.85, 0xfafafa, 3, 0.012),
  "towel-grey": () => folded(1.3, 0.2, 0.85, 0x8f96a0, 3, 0.012),
  cover: () => folded(1.35, 0.17, 0.9, 0x1795a3, 2, 0.01),
  "tape-blue": () => group(at(tapeRoll(0x2f7fd6, 0.55, 0.3, 0.42), -0.2, 0, 0), at(tapeRoll(0x2f7fd6, 0.55, 0.3, 0.42), 0.55, 0.55, 0.35, 0, 0, Math.PI / 2)),
  "tape-beige": () => group(at(tapeRoll(0xe6c6a5, 0.55, 0.3, 0.42), -0.2, 0, 0), at(tapeRoll(0xe6c6a5, 0.55, 0.3, 0.42), 0.55, 0.55, 0.35, 0, 0, Math.PI / 2)),
  "tape-white": () => group(at(tapeRoll(0xf8f8f5, 0.42, 0.26, 0.32, { material: mat(0xf8f8f5, { roughness: 0.7 }) }), -0.35, 0, 0), at(tapeRoll(0xf8f8f5, 0.42, 0.26, 0.32, { material: mat(0xf8f8f5, { roughness: 0.7 }) }), 0.42, 0.42, 0.2, 0, 0.3, Math.PI / 2)),
  bandage: () => group(at(tapeRoll(0xe5533e, 0.42, 0.14, 0.62, { material: fabric(0xe5533e) }), -0.35, 0, 0), at(tapeRoll(0x2d6fd0, 0.42, 0.14, 0.62, { material: fabric(0x2d6fd0) }), 0.45, 0.42, 0.25, Math.PI / 2, 0, 0.5)),
  tub: () => {
    const r = 0.6, h = 1.05;
    const body = mesh(lathe([[0, 0], [r * 0.92, 0], [r * 0.95, 0.02], [r, h * 0.9], [r * 1.01, h], [0, h]]), plastic(0xf6f7f8, { roughness: 0.45 }));
    const lid = at(mesh(rbox(r * 2.08, 0.14, r * 2.08, 0.06), plastic(0x2a74c9)), 0, h + 0.06, 0);
    lid.geometry = new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.14, 96);
    const lip = at(mesh(new THREE.TorusGeometry(r * 1.035, 0.025, 12, 96), plastic(0x2a74c9)), 0, h + 0.13, 0, Math.PI / 2);
    return group(body, lid, lip, label(r * 0.985, 0.2, 0.55, "#2a74c9"));
  },
  "gel-bottle": () => {
    const one = () => {
      const r = 0.26, h = 0.95;
      const b = mesh(lathe([[0, 0], [r * 0.94, 0], [r, 0.03], [r, h * 0.8], [r * 0.7, h * 0.92], [r * 0.42, h * 0.95], [0, h * 0.95]]), plastic(0x5bb8e8, { roughness: 0.2, transmission: 0.35, thickness: 0.4 }));
      const cap = at(mesh(lathe([[0, 0], [r * 0.5, 0], [r * 0.5, 0.12], [r * 0.2, 0.26], [0, 0.27]], 48), plastic(0xf7f7f7)), 0, h * 0.95, 0);
      return group(b, cap, label(r + 0.004, 0.18, 0.42, "#1f8fd0"));
    };
    return group(at(one(), -0.3, 0, 0, 0, 0.4), at(one(), 0.32, 0, 0.25, 0, -0.3));
  },
  bottle: () => pumpBottle(0xf3ece2, 0xffffff, 0.36, 1.25, { label: "#0a8f9a" }),
  sanitiser: () => {
    const g = pumpBottle(0xeaf4fb, 0xffffff, 0.34, 1.05, { bodyMat: mat(0xe8f3fa, { roughness: 0.08, transmission: 0.9, thickness: 0.5, ior: 1.45 }), label: "#2a74c9" });
    const gel = mesh(lathe([[0, 0.02], [0.32, 0.02], [0.32, 0.7], [0, 0.7]]), mat(0x9fd3f0, { roughness: 0.1, transmission: 0.6, thickness: 0.6 }), false);
    g.add(gel);
    return g;
  },
  gloves: () => gloveBox(0x3f86e6),
  "gloves-purple": () => gloveBox(0x8a5ce8),
  mask: () => {
    const w = 1.5, h = 0.8;
    const geo = new THREE.PlaneGeometry(w, h, 120, 60);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const pleat = Math.abs(y) < h * 0.36 ? 0.035 * Math.sign(Math.sin((y / h) * Math.PI * 7)) * Math.pow(Math.abs(Math.sin((y / h) * Math.PI * 7)), 0.5) : 0;
      const bulge = 0.12 * Math.cos((x / w) * Math.PI) * Math.cos((y / h) * Math.PI * 0.9);
      p.setZ(i, bulge + pleat);
    }
    geo.computeVertexNormals();
    const face = mesh(geo, fabric(0x6faee8));
    face.material.side = THREE.DoubleSide;
    const edge = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.9 });
    const loop = (s) => mesh(ribbonGeo([[s * w * 0.5, h * 0.38, 0], [s * (w * 0.5 + 0.28), h * 0.3, -0.04], [s * (w * 0.5 + 0.34), 0, -0.06], [s * (w * 0.5 + 0.28), -h * 0.3, -0.04], [s * w * 0.5, -h * 0.38, 0]], 0.02, 0.02, 80), edge);
    const nose = at(mesh(rbox(0.5, 0.025, 0.02, 0.008), mat(0xffffff, { roughness: 0.5 })), 0, h * 0.44, 0.03);
    const m = group(face, loop(1), loop(-1), nose);
    m.rotation.set(-0.35, 0.15, 0.06);
    m.position.y = 0.42;
    return m;
  },
  apron: () => {
    const film = mat(0xdcecf8, { roughness: 0.22, clearcoat: 0.8, transmission: 0.2, thickness: 0.2 });
    const roll = at(group(mesh(ringGeo(0.42, 0.13, 1.4, 0.02), film), mesh(ringGeo(0.13, 0.1, 1.4, 0.006), mat(CARD, { roughness: 0.9 }))), 0.7, 0.42, 0, 0, 0, Math.PI / 2);
    roll.rotation.order = "YXZ";
    roll.rotation.y = -0.55;
    const sheet = at(mesh(wobble(rbox(1.36, 0.006, 0.8, 0.002, 2), 0.004, 10), film), -0.106, 0.004, -0.025, 0, -0.55, 0);
    return group(roll, sheet);
  },
  wipes: () => {
    const r = 0.45, h = 1.05;
    const body = mesh(lathe([[0, 0], [r * 0.95, 0], [r, 0.03], [r, h], [0, h]]), plastic(0xfafafa, { roughness: 0.4 }));
    const lid = at(mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.16, 96), plastic(0x16a39a)), 0, h + 0.08, 0);
    const tuftGeo = wobble(new THREE.SphereGeometry(0.16, 48, 32), 0.05, 9, 7);
    const tuft = at(mesh(tuftGeo, fabric(0xfdfdfb)), 0.02, h + 0.24, 0);
    tuft.scale.set(1.1, 1.4, 0.7);
    return group(body, lid, tuft, label(r + 0.004, 0.18, 0.6, "#16a39a"));
  },
  "band-yellow": () => exerciseBand(0xf2c230),
  "band-red": () => exerciseBand(0xd9382f),
  "band-green": () => exerciseBand(0x2f9e57),
  putty: () => {
    const tub = mesh(lathe([[0, 0], [0.38, 0], [0.4, 0.02], [0.42, 0.42], [0.39, 0.42], [0.37, 0.05], [0, 0.05]]), plastic(0xf5f5f5, { roughness: 0.35 }));
    const lid = at(mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 96), plastic(0xf5f5f5, { roughness: 0.35 })), 0.75, 0.05, 0.25);
    const blob = at(mesh(wobble(new THREE.SphereGeometry(0.42, 64, 48), 0.04, 5, 3), mat(0xf0b33c, { roughness: 0.38, clearcoat: 0.3 })), 0, 0.42, 0);
    blob.scale.set(1, 0.62, 1);
    return group(tub, lid, blob);
  },
  roller: () => {
    const r = 0.32, l = 1.7;
    const foam = mesh(lathe([[0, 0], [r - 0.04, 0], [r, 0.04], [r, l - 0.04], [r - 0.04, l], [0, l]], 128), mat(0x2f80ee, { roughness: 0.95 }));
    return at(group(foam), l / 2, r, 0, 0, -0.35, Math.PI / 2);
  },
  ball: () => {
    const bm = mat(0xf2643f, { roughness: 0.55, clearcoat: 0.2 });
    const g = group(mesh(new THREE.SphereGeometry(0.5, 64, 48), bm));
    const n = 150;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, rr = Math.sqrt(1 - y * y), th = i * 2.39996;
      const dir = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
      const s = mesh(new THREE.ConeGeometry(0.045, 0.11, 16), bm);
      s.position.copy(dir.clone().multiplyScalar(0.53));
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.add(s);
    }
    g.position.y = 0.58;
    return g;
  },
  needles: () => {
    const g = new THREE.Group();
    const steel = mat(0xd9dde2, { metalness: 1, roughness: 0.18 });
    const copper = mat(0xc77b45, { metalness: 1, roughness: 0.3 });
    const tubeM = mat(0xeef6fb, { roughness: 0.15, transmission: 0.7, thickness: 0.1 });
    const pack = at(mesh(rbox(1.5, 0.06, 0.9, 0.025), plastic(0xf8fafc, { roughness: 0.5 })), 0, 0.03, -0.1);
    const band = at(mesh(rbox(0.4, 0.062, 0.905, 0.02), plastic(0x2c8f8a, { roughness: 0.5 })), -0.55, 0.031, -0.1);
    g.add(pack, band);
    [-0.25, -0.05, 0.15].forEach((z, i) => {
      const n = new THREE.Group();
      n.add(at(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 24), copper), 0, 0, 0));
      n.add(at(mesh(new THREE.CylinderGeometry(0.009, 0.004, 0.95, 12), steel), 0, 0.65, 0));
      n.add(at(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24), copper), 0, -0.19, 0));
      at(n, -0.1 + i * 0.05, 0.1 + 0.04, z + 0.1, 0, 0.25 - i * 0.12, -Math.PI / 2);
      g.add(n);
      if (i === 2) g.add(at(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 24, 1, true), tubeM), 0.05, 0.13, z + 0.38, 0, 0.1, -Math.PI / 2));
    });
    return g;
  },
  sharps: () => {
    const body = mesh(lathe([[0, 0], [0.5, 0], [0.52, 0.03], [0.56, 0.95], [0, 0.95]]), plastic(0xf6c500, { roughness: 0.4 }));
    const lid = at(mesh(lathe([[0, 0], [0.6, 0], [0.6, 0.1], [0.5, 0.2], [0, 0.22]]), plastic(0xd8352a)), 0, 0.93, 0);
    const flap = at(mesh(rbox(0.5, 0.06, 0.26, 0.03), plastic(0xd8352a)), 0.1, 1.17, 0.05, 0, 0.3, 0.12);
    return group(body, lid, flap);
  },
  ice: () => group(at(pouch(0xf4f8fc, 0x3f8fe0), 0, 0, 0, 0, 0.2), at(pouch(0xf4f8fc, 0x3f8fe0), 0.1, 0.22, 0.05, 0, -0.25, 0.05)),
  hotpack: () => group(at(pouch(0xfdf3ec, 0xf06a3a), 0, 0, 0, 0, 0.2), at(pouch(0xfdf3ec, 0xf06a3a), 0.1, 0.22, 0.05, 0, -0.25, 0.05)),
  electrodes: () => {
    const g = new THREE.Group();
    const sheet = at(mesh(rbox(1.6, 0.012, 0.95, 0.006), mat(0xffffff, { roughness: 0.2, transmission: 0.5, thickness: 0.05 })), 0, 0.006, 0);
    g.add(sheet);
    [-0.38, 0.38].forEach((x, i) => {
      const gelPad = at(mesh(rbox(0.66, 0.03, 0.66, 0.08), mat(0x3d93db, { roughness: 0.15, clearcoat: 1 })), x, 0.027, 0);
      const top = at(mesh(rbox(0.6, 0.05, 0.6, 0.09), fabric(0xf4f5f7)), x, 0.065, 0);
      const snap = at(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 24), mat(0xb8bec6, { metalness: 1, roughness: 0.25 })), x, 0.09, -0.24);
      const wire = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.1, -0.26), new THREE.Vector3(x + (i ? 0.15 : -0.15), 0.14, -0.55), new THREE.Vector3(x * 0.6, 0.03, -0.75), new THREE.Vector3(0.1, 0.03, -0.62), new THREE.Vector3(0.0, 0.03, -0.9)]), 120, 0.028, 12), plastic(0x2b3038));
      g.add(gelPad, top, snap, wire);
    });
    g.rotation.y = 0.12;
    return g;
  },
  box: () => {
    const b = at(mesh(rbox(1.4, 0.9, 1.0, 0.02), mat(CARD, { roughness: 0.88 })), 0, 0.45, 0);
    const flapLine = at(mesh(new THREE.BoxGeometry(1.401, 0.004, 0.006), mat(0x9c774a)), 0, 0.9, 0);
    const tape = at(mesh(new THREE.BoxGeometry(1.42, 0.004, 0.2), mat(0xb48a55, { roughness: 0.25, clearcoat: 0.8, transparent: true, opacity: 0.9 })), 0, 0.903, 0);
    const tapeDown = at(mesh(new THREE.BoxGeometry(0.004, 0.3, 0.2), mat(0xb48a55, { roughness: 0.25, clearcoat: 0.8, transparent: true, opacity: 0.9 })), 0.701, 0.75, 0);
    return group(b, flapLine, tape, tapeDown);
  },
};

// ------------------------------------------------------------------ the studio
window.ITEMS = Object.keys(M);
window.renderItem = async (name) => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKDROP);
  scene.environment = envTex;
  scene.environmentIntensity = 0.7;

  const obj = M[name]();
  // Same crop for every item: centred, standing on the floor, scaled so its bounding sphere fills the same share.
  const box = new THREE.Box3().setFromObject(obj);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const s = 1 / sphere.radius;
  obj.scale.multiplyScalar(s);
  const box2 = new THREE.Box3().setFromObject(obj);
  const c = box2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box2.min.y;
  scene.add(obj);
  const h = box2.max.y - box2.min.y;

  // Floor: catches shadows, otherwise the backdrop colour.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // A soft contact shadow right under the object.
  const blob = document.createElement("canvas");
  blob.width = blob.height = 256;
  const bg = blob.getContext("2d");
  const grad = bg.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(40,45,55,0.32)");
  grad.addColorStop(0.55, "rgba(40,45,55,0.12)");
  grad.addColorStop(1, "rgba(40,45,55,0)");
  bg.fillStyle = grad;
  bg.fillRect(0, 0, 256, 256);
  const bw = box2.max.x - box2.min.x, bd = box2.max.z - box2.min.z;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(bw * 1.25, bd * 1.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  scene.add(contact);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2.2, 4.2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -2.5;
  key.shadow.camera.right = key.shadow.camera.top = 2.5;
  key.shadow.radius = 14;
  key.shadow.blurSamples = 25;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe9ff, 0.7);
  rim.position.set(3, 2.5, -3);
  scene.add(rim);

  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const target = new THREE.Vector3(0, h * 0.45, 0);
  cam.position.set(0, h * 0.45 + 2.1, 4.35);
  cam.lookAt(target);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL("image/png");
  scene.traverse((o) => o.geometry?.dispose?.());
  return url;
};
window.ready = true;
