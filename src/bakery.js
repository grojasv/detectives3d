// The bakery: a handcrafted miniature diorama, built from code.
//
// createBakery() returns a THREE.Group:
//   - floor at y = 0, footprint x, z in [-4.5, 4.5] (a rounded, bevelled plinth hangs below)
//   - back wall at z = -4.5 and left wall at x = -4.5 (3.8 high); front and right are open
//   - the central floor [-2.4, 2.4] x [-2.4, 2.4] is kept clear for the owl (only a flat rug)
//   - userData.spots: the centres of the 5 investigation props, in this order:
//       cake, oven, letter, flour sack, bread basket
//
// No lights and no camera here. Everything static is merged by material into a handful of
// meshes with vertex colours (about 7 draw calls). Contact shadows, the window's evening sky,
// the lamps' bulbs and their soft glows are baked into geometry.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------------------

const HALF = 4.5;          // the footprint is [-HALF, HALF] in x and z
const WT = 0.22;           // wall thickness
const IN = -HALF + WT;     // inner face of both walls (x = IN for the left wall, z = IN for the back)
const H = 3.84;            // wall height, cap included
const WIN = { u: 0.4, hw: 0.8, y0: 1.34, spring: 2.4 }; // the arched window in the back wall
const CAM_DIR = new THREE.Vector3(0.624, 0.469, 0.624).normalize(); // towards the camera

const P = {
  tealDeep: '#2b6d71', tealUp: '#4d9893', seam: '#173f43',
  cab: '#5c9f97', cabPanel: '#6db0a6', cabDark: '#2c5f62',
  honey: '#d39a55', honeyLight: '#e6b46f', honeyDark: '#9c6130', floor: '#dba264', floorGap: '#7b4a25',
  cream: '#f5e7ca', white: '#fbf6ec', paper: '#fbf1dc',
  brass: '#e0ad4a', copper: '#cc723d', copperIn: '#e59a62',
  terracotta: '#cf6c43', brick: '#b65537', brickLight: '#d98457', soot: '#2a140c',
  pink: '#f4a3b6', rose: '#e0758d', mint: '#9ad6c2', butter: '#f7cf63', coral: '#ef8a6f', lilac: '#bba2e0',
  bread: '#d08b40', crust: '#ad662b', score: '#f2d39a',
  leaf: ['#4f8f45', '#6aa851', '#83bd60', '#3f7d3f'],
  plinth: '#27485a', plinthTrim: '#e0b45a',
  shadow: '#2a140b',
};

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const col = (c) => (c instanceof THREE.Color ? c.clone() : new THREE.Color(c));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerpC = (a, b, t) => col(a).lerp(col(b), t);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tint(c, r, amt = 0.08) {
  const k = col(c);
  k.offsetHSL((r() - 0.5) * amt * 0.25, (r() - 0.5) * amt * 0.6, (r() - 0.5) * amt);
  return k;
}

function mat(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    V(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    V(sx, sy, sz),
  );
}

function wallBasis(wall) {
  const m = new THREE.Matrix4();
  if (wall === 'back') { m.makeBasis(V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)); m.setPosition(0, 0, IN); }
  else { m.makeBasis(V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)); m.setPosition(IN, 0, 0); } // u = -z
  return m;
}

// geometry shorthands
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
// small things get fewer segments: the detail goes where the camera can see it
const cyl = (rt, rb, h, s = 16, open = false) =>
  new THREE.CylinderGeometry(rt, rb, h, Math.min(s, Math.max(6, Math.round(Math.max(rt, rb) * 110))), 1, open);
const sph = (r, ws = 14, hs = 10) =>
  new THREE.SphereGeometry(r, Math.min(ws, Math.max(5, Math.round(r * 95))), Math.min(hs, Math.max(3, Math.round(r * 62))));
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const torus = (r, t, rs = 8, ts = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const lathe = (pts, s = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), s);
const tube = (pts, seg = 16, r = 0.02, rs = 6, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rs, closed);

function archShape(cx, y0, hw, spring, path = new THREE.Shape()) {
  path.moveTo(cx - hw, y0);
  path.lineTo(cx + hw, y0);
  path.lineTo(cx + hw, spring);
  path.absarc(cx, spring, hw, 0, Math.PI, false);
  path.lineTo(cx - hw, y0);
  return path;
}

function heartShape(s = 1) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.9 * s);
  h.bezierCurveTo(-0.2 * s, -0.6 * s, -1.0 * s, -0.25 * s, -0.95 * s, 0.3 * s);
  h.bezierCurveTo(-0.9 * s, 0.85 * s, -0.2 * s, 0.95 * s, 0, 0.45 * s);
  h.bezierCurveTo(0.2 * s, 0.95 * s, 0.9 * s, 0.85 * s, 0.95 * s, 0.3 * s);
  h.bezierCurveTo(1.0 * s, -0.25 * s, 0.2 * s, -0.6 * s, 0, -0.9 * s);
  return h;
}

function starShape(r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 ? r * 0.32 : r;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

// ---------------------------------------------------------------------------------------------
// The kit: collects transformed, vertex-coloured pieces into material buckets
// ---------------------------------------------------------------------------------------------

class Kit {
  constructor() {
    this.b = { main: [], gloss: [], glass: [], glow: [], shade: [], light: [] };
    this.st = [new THREE.Matrix4()];
  }

  get top() { return this.st[this.st.length - 1]; }
  push(m) { this.st.push(this.top.clone().multiply(m)); return this; }
  pop() { this.st.pop(); return this; }
  at(x, y, z, ry, fn) { this.push(mat(x, y, z, 0, ry)); fn(); this.pop(); }
  onWall(wall, fn) { this.push(wallBasis(wall)); fn(); this.pop(); }
  wp(x, y, z) { return V(x, y, z).applyMatrix4(this.top); }

  // geo: a BufferGeometry. c: colour, or fn(localPos, faceIndex) -> colour
  // o: p [x,y,z], r [rx,ry,rz], s (number | [sx,sy,sz]), m bucket, face (flat colour per
  //    triangle, from its centre), vary (random lightness per triangle), ao (darken near floor)
  add(geo, c, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.clearGroups();
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    const s = o.s === undefined ? [1, 1, 1] : (Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]);
    const M = this.top.clone().multiply(mat(p[0], p[1], p[2], r[0], r[1], r[2], s[0], s[1], s[2]));

    const pos = g.attributes.position, n = pos.count;
    const colors = new Float32Array(n * 3);
    const fn = typeof c === 'function' ? c : null;
    const base = fn ? null : col(c);
    const rv = o.vary ? rng(o.seed ?? (n * 7 + 13)) : null;
    const v = V(), cen = V(), cc = new THREE.Color();
    for (let t = 0; t < n; t += 3) {
      let faceC = null;
      if (fn && o.face) {
        cen.set(0, 0, 0);
        for (let j = 0; j < 3; j++) cen.add(v.fromBufferAttribute(pos, t + j));
        cen.multiplyScalar(1 / 3);
        faceC = col(fn(cen, t / 3));
      }
      const f = rv ? 1 + (rv() - 0.5) * o.vary : 1;
      for (let j = 0; j < 3; j++) {
        if (faceC) cc.copy(faceC);
        else if (fn) cc.copy(col(fn(v.fromBufferAttribute(pos, t + j), t / 3)));
        else cc.copy(base);
        colors[(t + j) * 3] = cc.r * f; colors[(t + j) * 3 + 1] = cc.g * f; colors[(t + j) * 3 + 2] = cc.b * f;
      }
    }
    g.applyMatrix4(M);
    if (M.determinant() < 0) flipWinding(g, colors);

    const m = o.m || 'main';
    if (o.ao !== false && (m === 'main' || m === 'gloss')) {
      for (let i = 0; i < n; i++) {
        const y = pos.getY(i);
        const k = 0.68 + 0.32 * smooth(-0.02, 0.5, y);
        colors[i * 3] *= k; colors[i * 3 + 1] *= k; colors[i * 3 + 2] *= k;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.b[m].push(g);
    return g;
  }

  // flat, alpha-faded geometry in a plane (local XY, normal +Z) mapped by M (default: current)
  // rings: [[radius, weight]...] around (cx, cy); kind 'shade' (dark, RGBA) or 'light' (additive RGB)
  disc(cx, cy, r, strength, o = {}) {
    const { soft = r * 0.6, seg = 28, sx = 1, sy = 1, kind = 'shade', color } = o;
    const rings = kind === 'shade'
      ? [[0, 1], [r * 0.55, 1], [r, 0.78], [r + soft * 0.5, 0.26], [r + soft, 0]]
      : [[0, 1], [r * 0.3, 0.72], [r * 0.6, 0.3], [r * 0.82, 0.1], [r, 0]];
    const pts = [], w = [];
    const tris = [];
    const ring = (i, a) => [cx + Math.cos(a) * rings[i][0] * sx, cy + Math.sin(a) * rings[i][0] * sy];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
        const q = [ring(i, a0), ring(i, a1), ring(i + 1, a1), ring(i + 1, a0)];
        const ws = [rings[i][1], rings[i][1], rings[i + 1][1], rings[i + 1][1]];
        if (i === 0) tris.push([q[0], ws[0]], [q[2], ws[2]], [q[3], ws[3]]);
        else tris.push([q[0], ws[0]], [q[1], ws[1]], [q[2], ws[2]], [q[0], ws[0]], [q[2], ws[2]], [q[3], ws[3]]);
      }
    }
    for (const [p2, wt] of tris) { pts.push(p2); w.push(wt); }
    this._flat(pts, w, strength, kind, color, o.M, o.abs);
  }

  rect(cx, cy, w, h, strength, o = {}) {
    const { soft = 0.3, kind = 'shade', color } = o;
    const xs = [cx - w / 2 - soft, cx - w / 2 - soft * 0.45, cx - w / 2, cx + w / 2, cx + w / 2 + soft * 0.45, cx + w / 2 + soft];
    const ys = [cy - h / 2 - soft, cy - h / 2 - soft * 0.45, cy - h / 2, cy + h / 2, cy + h / 2 + soft * 0.45, cy + h / 2 + soft];
    const fa = [0, 0.26, 1, 1, 0.26, 0];
    const fy = o.oneSided ? [1, 1, 1, 1, 0.26, 0] : fa; // fade only upwards (wall bases)
    const pts = [], wts = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
      for (const [a, b] of c) { pts.push([xs[a], ys[b]]); wts.push(fa[a] * fy[b]); }
    }
    this._flat(pts, wts, strength, kind, color, o.M);
  }

  _flat(pts, wts, strength, kind, color, M0, abs) {
    const M = abs ? M0 : M0 ? this.top.clone().multiply(M0) : this.top;
    const n = pts.length;
    const pos = new Float32Array(n * 3);
    const isShade = kind === 'shade';
    const cs = new Float32Array(n * (isShade ? 4 : 3));
    const sc = col(color || (isShade ? P.shadow : '#ffb35a'));
    const v = V();
    for (let i = 0; i < n; i++) {
      v.set(pts[i][0], pts[i][1], 0).applyMatrix4(M);
      v.x = Math.min(HALF, Math.max(-HALF, v.x)); v.z = Math.min(HALF, Math.max(-HALF, v.z)); v.y = Math.min(H, Math.max(0.002, v.y));
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      const a = wts[i] * strength;
      if (isShade) { cs[i * 4] = sc.r; cs[i * 4 + 1] = sc.g; cs[i * 4 + 2] = sc.b; cs[i * 4 + 3] = a; }
      else { cs[i * 3] = sc.r * a; cs[i * 3 + 1] = sc.g * a; cs[i * 3 + 2] = sc.b * a; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cs, isShade ? 4 : 3));
    this.b[isShade ? 'shade' : 'light'].push(g);
  }

  // contact shadow on the floor (world x, z)
  floorShadow(x, z, w, d, s, soft = 0.3) { this.rect(x, -z, w, d, s, { soft, M: FLOOR_M }); }
  floorBlob(x, z, r, s, o = {}) { this.disc(x, -z, r, s, { ...o, M: FLOOR_M }); }
  // light pool on the floor
  floorGlow(x, z, r, s, color) { this.disc(x, -z, r, s, { kind: 'light', color, M: FLOOR_LIGHT_M, seg: 32 }); }
  // a soft halo facing the camera, centred on a world point
  halo(p, r, s, color) {
    const m = new THREE.Matrix4().lookAt(CAM_DIR, V(), V(0, 1, 0));
    m.setPosition(p);
    this.disc(0, 0, r, s, { kind: 'light', color, M: m, seg: 20, abs: true });
  }
}

const FLOOR_M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.004, 0);
const FLOOR_LIGHT_M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.03, 0);
const WALL_FX = 0.042; // shadows / glows painted on the wall boards (in wall basis, w)

function flipWinding(g, colors) {
  const arrs = [g.attributes.position.array, g.attributes.normal.array, colors];
  for (const a of arrs) {
    for (let t = 0; t < a.length; t += 9) {
      for (let k = 0; k < 3; k++) { const tmp = a[t + 3 + k]; a[t + 3 + k] = a[t + 6 + k]; a[t + 6 + k] = tmp; }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Base, floor and rug
// ---------------------------------------------------------------------------------------------

function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function slab(k, size, yTop, depth, bevel, color, o = {}) {
  const inner = size - bevel * 2;
  const g = new THREE.ExtrudeGeometry(roundedRect(inner, inner, 0.16), {
    depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3, curveSegments: 5,
  });
  // extrusion runs along +z: lay it down so it runs along +y and its top lands on yTop
  k.add(g, color, { p: [0, yTop - depth + bevel, 0], r: [-Math.PI / 2, 0, 0], ao: false, ...o });
}

function buildBase(k) {
  slab(k, 9.0, -0.24, 0.36, 0.07, P.plinth, {
    face: false,
    // a gentle vertical gradient: darker at the very bottom
  });
  slab(k, 9.0, -0.17, 0.08, 0.025, P.plinthTrim, { m: 'gloss' });
  slab(k, 9.0, -0.015, 0.16, 0.04, P.honeyDark);
  k.add(box(8.9, 0.01, 8.9), P.floorGap, { p: [0, -0.02, 0], ao: false });

  // honey floor boards, staggered
  const r = rng(11);
  const rowW = 0.36;
  for (let z = -HALF + 0.04; z < HALF - 0.05; z += rowW) {
    const z1 = Math.min(z + rowW, HALF - 0.04);
    let x = -HALF + 0.04 - r() * 1.2;
    while (x < HALF - 0.04) {
      const len = 1.1 + r() * 1.6;
      const xa = Math.max(x, -HALF + 0.04), xb = Math.min(x + len, HALF - 0.04);
      if (xb - xa > 0.08) {
        const c = tint(r() < 0.12 ? P.honey : P.floor, r, 0.12);
        k.add(box(xb - xa - 0.022, 0.05, z1 - z - 0.024), c, { p: [(xa + xb) / 2, -0.025, (z + z1) / 2], ao: false });
      }
      x += len;
    }
  }
}

function buildRug(k) {
  const cz = 0.35;
  const layers = [
    [2.05, 0.008, P.rose],
    [1.92, 0.012, P.cream],
    [1.62, 0.016, '#f2b7c0'],
    [1.5, 0.019, P.cream],
    [0.95, 0.022, '#a9d8c6'],
    [0.82, 0.025, P.cream],
  ];
  for (const [r, h, c] of layers) k.add(cyl(r, r, h, 40), c, { p: [0, h / 2, cz], ao: false });
  // scalloped edge + little dots
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    k.add(cyl(0.16, 0.16, 0.008, 10), P.rose, { p: [Math.cos(a) * 2.05, 0.004, cz + Math.sin(a) * 2.05], ao: false });
    if (i % 2 === 0) k.add(cyl(0.05, 0.05, 0.02, 8), P.butter, { p: [Math.cos(a + 0.11) * 1.77, 0.012, cz + Math.sin(a + 0.11) * 1.77], ao: false });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.add(cyl(0.11, 0.11, 0.023, 10), i % 2 ? P.pink : P.mint, { p: [Math.cos(a) * 1.22, 0.012, cz + Math.sin(a) * 1.22], ao: false });
  }
  k.add(new THREE.ShapeGeometry(heartShape(0.32), 10), P.rose, { p: [0, 0.027, cz], r: [-Math.PI / 2, 0, 0], ao: false });
  // the rug's own soft edge shadow
  k.disc(0, -cz, 2.05, 0.18, { soft: 0.12, M: FLOOR_M, seg: 40 });
}

// ---------------------------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------------------------

function boards(k, u0, u1, v0, v1, color, seed, window) {
  const r = rng(seed);
  const bw = 0.3;
  for (let u = u0; u < u1 - 0.02; u += bw) {
    const ua = u, ub = Math.min(u + bw, u1);
    const c = tint(color, r, 0.1);
    const holeA = WIN.u - WIN.hw, holeB = WIN.u + WIN.hw;
    if (window && ub > holeA - 0.001 && ua < holeB + 0.001) {
      // around the arch: thin slivers that follow its curve (the frame hides the steps)
      const n = 6, sw = (ub - ua - 0.018) / n;
      for (let i = 0; i < n; i++) {
        const sa = ua + 0.009 + i * sw, sb = sa + sw;
        const d = Math.max(0, Math.max(sa, sb) < WIN.u ? WIN.u - sb : sa > WIN.u ? sa - WIN.u : 0);
        const inside = sb > holeA && sa < holeB;
        const top = inside ? WIN.spring + Math.sqrt(Math.max(0, WIN.hw * WIN.hw - d * d)) : v0;
        if (top < v1 - 0.02) k.add(box(sw, v1 - top, 0.035), c, { p: [(sa + sb) / 2, (top + v1) / 2, 0.0175] });
      }
      continue;
    }
    k.add(box(ub - ua - 0.018, v1 - v0, 0.035), c, { p: [(ua + ub) / 2, (v0 + v1) / 2, 0.0175] });
  }
}

function buildWall(k, wall) {
  const back = wall === 'back';
  // left wall u runs from z=4.5 (u=-4.5) to the back. The open (cut) end stops 2 cm short so its
  // cream end cap is the only face there (no z-fighting with the boards)
  const u0 = back ? -HALF : -HALF + 0.02, u1 = back ? HALF - 0.02 : -IN;
  k.onWall(wall, () => {
    // backing (dark seams between the boards), with the arched hole in the back wall
    const s = new THREE.Shape();
    s.moveTo(u0, 0); s.lineTo(u1, 0); s.lineTo(u1, H - 0.1); s.lineTo(u0, H - 0.1); s.lineTo(u0, 0);
    if (back) s.holes.push(archShape(WIN.u, WIN.y0, WIN.hw, WIN.spring, new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(s, { depth: WT, bevelEnabled: false, curveSegments: 20 });
    k.add(g, P.seam, { p: [0, 0, -WT] });

    // lower wainscot + upper boards
    boards(k, u0, u1, 0.14, 1.23, P.tealDeep, back ? 3 : 4, false);
    boards(k, u0, u1, 1.33, 3.62, P.tealUp, back ? 5 : 6, back);

    const mid = (u0 + u1) / 2, len = u1 - u0;
    k.add(box(len, 0.15, 0.06), P.honeyDark, { p: [mid, 0.075, 0.03] });          // baseboard
    k.add(box(len, 0.1, 0.07), P.honey, { p: [mid, 1.28, 0.035] });              // chair rail
    k.add(box(len, 0.035, 0.09), P.honeyLight, { p: [mid, 1.34, 0.045] });
    k.add(box(len, 0.14, 0.08), P.honey, { p: [mid, 3.67, 0.04] });              // crown
    k.add(box(len, 0.04, 0.11), P.honeyLight, { p: [mid, 3.6, 0.055] });
    // cream cap on top, across the wall's thickness
    k.add(rbox(len + 0.02, 0.1, WT + 0.08, 0.04), P.cream, { p: [back ? mid + 0.01 : mid - 0.01, H - 0.05, -WT / 2 + 0.04] });
    // cream cap on the cut end facing the camera
    k.add(rbox(0.12, H, WT + 0.04, 0.04), P.cream, { p: [back ? HALF - 0.06 : -HALF + 0.06, H / 2, -WT / 2 + 0.02] });

    // baked AO: along the floor, under the crown, in the corner
    // (kept inside the wall's length so nothing lands on the cut end)
    k.rect(mid, 0.02, len - 1.0, 0.05, 0.42, { soft: 0.5, oneSided: true, M: mat(0, 0, WALL_FX) });
    k.rect(mid, 3.57, len - 0.26, 0.02, 0.22, { soft: 0.12, M: mat(0, 0, WALL_FX) });
    k.rect(back ? -HALF + WT : HALF - WT, 1.9, 0.02, 3.7, 0.3, { soft: 0.45, M: mat(0, 0, WALL_FX) });
    // trim shadows
    k.rect(mid, 1.205, len - 0.14, 0.02, 0.25, { soft: 0.06, M: mat(0, 0, WALL_FX) });
  });
  // the floor darkens along the wall
  if (back) k.floorShadow(0, IN + 0.05, 9, 0.1, 0.38, 0.55);
  else k.floorShadow(IN + 0.05, 0, 0.1, 9, 0.38, 0.55);
}

// ---------------------------------------------------------------------------------------------
// The arched window with the evening sky
// ---------------------------------------------------------------------------------------------

function skyColor(v) {
  const stops = [
    [1.3, '#e98a7f'], [1.65, '#b8669a'], [2.05, '#6b4aa3'], [2.6, '#3b2f86'], [3.3, '#1e1b55'],
  ];
  if (v <= stops[0][0]) return col(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) return lerpC(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  }
  return col(stops[stops.length - 1][1]);
}

function buildWindow(k) {
  const { u, hw, y0, spring } = WIN;
  k.onWall('back', () => {
    // sky, in the hole
    const skyG = new THREE.ShapeGeometry(archShape(u, y0 - 0.02, hw + 0.04, spring), 20);
    // subdivide the sky shape a little so the gradient reads: a tall grid works better
    const grid = new THREE.PlaneGeometry(hw * 2 + 0.1, spring + hw - y0 + 0.1, 2, 12);
    k.add(grid, (p) => skyColor(p.y + (y0 + spring + hw) / 2), {
      m: 'glow', p: [u, (y0 + spring + hw) / 2, -0.205], ao: false,
    });
    skyG.dispose();
    const r = rng(77);
    // stars
    for (let i = 0; i < 14; i++) {
      const sx = u + (r() - 0.5) * hw * 1.7, sy = 2.05 + r() * 1.0;
      if (Math.hypot(sx - u, Math.max(0, sy - spring)) > hw - 0.05) continue;
      k.add(new THREE.ShapeGeometry(starShape(0.025 + r() * 0.03)), r() < 0.3 ? '#ffe9a8' : '#f4f0ff', { m: 'glow', p: [sx, sy, -0.2], ao: false });
    }
    // crescent moon
    k.add(cyl(0.15, 0.15, 0.005, 24), '#fff2c2', { m: 'glow', p: [u + 0.38, 2.86, -0.199], r: [Math.PI / 2, 0, 0], ao: false });
    k.add(cyl(0.135, 0.135, 0.005, 24), skyColor(2.9), { m: 'glow', p: [u + 0.45, 2.9, -0.196], r: [Math.PI / 2, 0, 0], ao: false });
    k.disc(u + 0.38, 2.86, 0.42, 0.35, { kind: 'light', color: '#9b8cff', M: mat(0, 0, -0.2) });
    // rooftops of the village
    const roofs = new THREE.Shape();
    const pts = [[-0.85, 1.3], [-0.85, 1.62], [-0.68, 1.78], [-0.5, 1.62], [-0.45, 1.62], [-0.45, 1.7], [-0.2, 1.92],
      [0.02, 1.7], [0.08, 1.7], [0.08, 1.95], [0.13, 2.2], [0.18, 1.95], [0.18, 1.72], [0.32, 1.72], [0.5, 1.88],
      [0.66, 1.68], [0.85, 1.68], [0.85, 1.3]];
    pts.forEach(([a, b], i) => (i ? roofs.lineTo(u + a, b) : roofs.moveTo(u + a, b)));
    k.add(new THREE.ShapeGeometry(roofs), '#2a2357', { m: 'glow', p: [0, 0, -0.19], ao: false });
    const lit = [[-0.7, 1.52], [-0.58, 1.52], [-0.28, 1.6], [-0.12, 1.6], [-0.2, 1.45], [0.13, 1.82], [0.4, 1.55], [0.58, 1.55], [0.7, 1.45]];
    for (const [a, b] of lit) k.add(box(0.05, 0.065, 0.004), '#ffc76a', { m: 'glow', p: [u + a, b, -0.186], ao: false });

    // glass
    k.add(new THREE.ShapeGeometry(archShape(u, y0, hw, spring), 20), '#d9e8ff', { m: 'glass', p: [0, 0, -0.1], ao: false });

    // frame: an arch ring standing proud of the wall
    const frame = archShape(u, y0 - 0.04, hw + 0.17, spring);
    frame.holes.push(archShape(u, y0, hw, spring, new THREE.Path()));
    k.add(new THREE.ExtrudeGeometry(frame, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 22 }),
      P.cream, { p: [0, 0, -WT + 0.016] });
    // keystone
    k.add(rbox(0.2, 0.26, 0.14, 0.03), P.honey, { p: [u, spring + hw + 0.06, 0.1] });
    // mullions + fanlight
    const mc = P.cream;
    k.add(box(0.05, spring + hw - y0, 0.05), mc, { p: [u, (y0 + spring + hw) / 2, -0.1] });
    k.add(box(hw * 2, 0.05, 0.05), mc, { p: [u, spring, -0.1] });
    k.add(box(hw * 2, 0.04, 0.05), mc, { p: [u, (y0 + spring) / 2 + 0.05, -0.1] });
    k.add(torus(hw * 0.5, 0.025, 6, 20, Math.PI), mc, { p: [u, spring, -0.1] });
    for (const a of [Math.PI * 0.25, Math.PI * 0.75]) {
      const L = hw - 0.02;
      k.add(box(L, 0.035, 0.05), mc, { p: [u + Math.cos(a) * L / 2, spring + Math.sin(a) * L / 2, -0.1], r: [0, 0, a] });
    }
    // sill + corbels
    k.add(rbox(hw * 2 + 0.6, 0.09, 0.42, 0.03), P.honey, { p: [u, y0 - 0.06, 0.14] });
    for (const s of [-1, 1]) k.add(rbox(0.1, 0.2, 0.18, 0.03), P.honeyDark, { p: [u + s * (hw + 0.12), y0 - 0.2, 0.09] });
    k.rect(u, y0 - 0.17, hw * 2 + 0.5, 0.06, 0.32, { soft: 0.16, M: mat(0, 0, WALL_FX) });

    // a pie cooling on the sill
    const pie = [u + 0.05, y0 + 0.0, 0.17];
    k.add(cyl(0.2, 0.16, 0.06, 20), '#9fb8c8', { m: 'gloss', p: [pie[0], pie[1] + 0.03, pie[2]] });
    k.add(cyl(0.205, 0.205, 0.03, 20), P.bread, { p: [pie[0], pie[1] + 0.07, pie[2]] });
    k.add(cyl(0.17, 0.17, 0.02, 20), '#c4314a', { m: 'gloss', p: [pie[0], pie[1] + 0.08, pie[2]] });
    for (let i = -2; i <= 2; i++) {
      k.add(box(0.035, 0.018, 0.34 - Math.abs(i) * 0.05), P.score, { p: [pie[0] + i * 0.065, pie[1] + 0.095, pie[2]] });
      k.add(box(0.34 - Math.abs(i) * 0.05, 0.018, 0.035), P.score, { p: [pie[0], pie[1] + 0.1, pie[2] + i * 0.065] });
    }
    k.add(torus(0.19, 0.025, 6, 22), P.crust, { p: [pie[0], pie[1] + 0.09, pie[2]], r: [Math.PI / 2, 0, 0] });
    // flower pots at both ends of the sill
    potPlant(k, u - hw + 0.05, y0, 0.18, 0.09, 0.13, 21, { flowers: P.pink });
    potPlant(k, u + hw - 0.05, y0, 0.18, 0.08, 0.12, 22, { flowers: P.butter });

    // curtains, tied back, and their rod
    for (const s of [-1, 1]) {
      const cu = u + s * (hw + 0.08);
      const pts = [[0.2, 0], [0.17, 0.25], [0.11, 0.6], [0.07, 0.78], [0.1, 0.95], [0.13, 1.4], [0.15, 1.88], [0.001, 1.9]];
      k.add(lathe(pts, 14), (p, i) => {
        const a = Math.atan2(p.z, p.x);
        return ((Math.floor(p.y / 0.11) + Math.floor((a + Math.PI) * 2.2)) % 2) ? P.pink : '#fde4e6';
      }, { face: true, p: [cu, y0 + 0.04, 0.18], s: [1, 1, 0.45] });
      k.add(torus(0.075, 0.022, 6, 14), P.rose, { p: [cu, y0 + 0.82, 0.18], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.5] });
    }
    k.add(cyl(0.018, 0.018, hw * 2 + 0.6, 8), P.brass, { m: 'gloss', p: [u, y0 + 1.95, 0.18], r: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) k.add(sph(0.04, 8, 6), P.brass, { m: 'gloss', p: [u + s * (hw + 0.32), y0 + 1.95, 0.18] });
    k.rect(u, spring - 0.3, hw * 2 + 0.6, 2.2, 0.1, { soft: 0.3, M: mat(0, 0, WALL_FX) });
  });
  // a cool wash of evening light on the floor under the window
  k.floorGlow(u, IN + 0.9, 1.3, 0.25, '#8f7cff');
  // planter box under the window
  k.at(u, 0, IN + 0.22, 0, () => {
    k.add(rbox(1.3, 0.34, 0.36, 0.03), P.honeyDark, { p: [0, 0.17, 0] });
    for (let i = 0; i < 6; i++) k.add(box(0.012, 0.3, 0.012), '#7a4a22', { p: [-0.54 + i * 0.216, 0.17, 0.182] });
    k.add(box(1.22, 0.04, 0.3), '#5b3a26', { p: [0, 0.33, 0] });
    const r = rng(9);
    const tulip = [P.rose, P.butter, P.pink, P.coral, '#f5f0f2'];
    for (let i = 0; i < 9; i++) {
      const x = -0.52 + i * 0.13, h = 0.3 + r() * 0.22, z = (r() - 0.5) * 0.14;
      k.add(cyl(0.008, 0.01, h, 5), '#4c8c3e', { p: [x, 0.33 + h / 2, z] });
      k.add(ico(1, 0), P.leaf[i % 4], { p: [x + 0.04, 0.4, z], r: [0.3, i, 0.9], s: [0.03, 0.12, 0.015] });
      k.add(lathe([[0.001, -0.04], [0.04, -0.03], [0.05, 0.02], [0.045, 0.06], [0.001, 0.05]], 8), tulip[i % 5], { p: [x, 0.33 + h + 0.03, z] });
    }
  });
  k.floorShadow(u, IN + 0.22, 1.3, 0.36, 0.5, 0.25);
}

// ---------------------------------------------------------------------------------------------
// Plants
// ---------------------------------------------------------------------------------------------

function potPlant(k, x, y, z, r, h, seed, o = {}) {
  const rr = rng(seed);
  const pc = o.pot || P.terracotta;
  k.add(lathe([[r * 0.7, 0], [r * 0.95, h * 0.8], [r, h * 0.82], [r * 1.12, h * 0.85], [r * 1.12, h], [r * 0.95, h], [0.001, h * 0.92]], 14),
    pc, { p: [x, y, z] });
  k.add(cyl(r * 0.92, r * 0.92, 0.01, 12), '#5a3a25', { p: [x, y + h * 0.93, z] });
  const n = o.leaves ?? 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rr();
    const tilt = 0.5 + rr() * 0.6, L = (o.size || 1) * (0.07 + rr() * 0.05);
    const d = r * 0.4 + L * 0.6;
    k.add(ico(1, 0), P.leaf[i % 4], {
      p: [x + Math.cos(a) * d, y + h + L * 0.6 + rr() * 0.05, z + Math.sin(a) * d],
      r: [0, -a, tilt], s: [L, L * 0.28, L * 0.55],
    });
  }
  if (o.flowers) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const fx = x + Math.cos(a) * r * 0.5, fz = z + Math.sin(a) * r * 0.5, fy = y + h + 0.1 + rr() * 0.05;
      k.add(sph(0.032, 8, 6), o.flowers, { p: [fx, fy, fz], s: [1, 0.7, 1] });
      k.add(sph(0.014, 6, 4), i % 2 ? P.white : '#fff0a0', { p: [fx, fy + 0.02, fz] });
    }
  }
}

// trailing ivy from a point, hanging down (world/stack coords)
function ivy(k, x, y, z, len, seed, dx = 0, dz = 0) {
  const r = rng(seed);
  const n = Math.round(len / 0.07);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const px = x + dx * t + Math.sin(t * 7 + seed) * 0.04, pz = z + dz * t + Math.cos(t * 5 + seed) * 0.03;
    const py = y - t * len;
    const side = i % 2 ? 1 : -1;
    k.add(ico(1, 0), P.leaf[(i + seed) % 4], {
      p: [px + side * 0.03, py, pz + 0.02], r: [0.4 * side, r() * 3, 0.6 * side], s: [0.055, 0.016, 0.04],
    });
  }
  k.add(tube([V(x, y + 0.02, z), V(x + dx * 0.5, y - len * 0.5, z + dz * 0.5 + 0.02), V(x + dx, y - len, z + dz + 0.02)], 8, 0.006, 4), '#3d6f35');
}

function bigPlant(k, x, z, seed) {
  const r = rng(seed);
  k.add(lathe([[0.2, 0], [0.26, 0.34], [0.3, 0.36], [0.3, 0.42], [0.26, 0.42], [0.001, 0.38]], 16), P.cream, { p: [x, 0, z] });
  k.add(torus(0.275, 0.018, 6, 20), P.rose, { p: [x, 0.25, z], r: [Math.PI / 2, 0, 0] });
  k.add(cyl(0.25, 0.25, 0.02, 14), '#5a3a25', { p: [x, 0.38, z] });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 * 2.3 + r();
    const h = 0.5 + (i / 16) * 0.7 + r() * 0.1;
    const d = 0.08 + r() * 0.2;
    const L = 0.13 + r() * 0.06;
    k.add(cyl(0.008, 0.01, h - 0.38, 4), '#4c7f3c', { p: [x + Math.cos(a) * d * 0.5, 0.38 + (h - 0.38) / 2, z + Math.sin(a) * d * 0.5], r: [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2] });
    k.add(ico(1, 1), P.leaf[i % 4], { p: [x + Math.cos(a) * d, h, z + Math.sin(a) * d], r: [0, -a, 0.5 + r() * 0.5], s: [L, L * 0.2, L * 0.7] });
  }
  k.floorBlob(x, z, 0.3, 0.55, { soft: 0.22 });
}

// ---------------------------------------------------------------------------------------------
// Little bakery things
// ---------------------------------------------------------------------------------------------

function jar(k, x, y, z, r, h, fill, lid = P.brass, seed = 1) {
  k.add(cyl(r * 0.86, r * 0.86, h * 0.72, 12), fill, { p: [x, y + h * 0.37, z], vary: 0.15, seed });
  k.add(cyl(r, r, h, 14), '#e6f2ff', { m: 'glass', p: [x, y + h / 2, z], ao: false });
  k.add(cyl(r * 1.05, r * 1.05, 0.035, 14), lid, { m: 'gloss', p: [x, y + h + 0.017, z] });
  k.add(sph(r * 0.3, 8, 6), lid, { m: 'gloss', p: [x, y + h + 0.045, z], s: [1, 0.6, 1] });
  k.add(cyl(r * 1.005, r * 1.005, h * 0.22, 14, true), P.paper, { p: [x, y + h * 0.5, z] });
}

function macaron(k, x, y, z, c, s = 1) {
  k.add(sph(0.05 * s, 9, 5), c, { p: [x, y + 0.02 * s, z], s: [1, 0.42, 1] });
  k.add(cyl(0.043 * s, 0.043 * s, 0.018 * s, 10), P.white, { p: [x, y + 0.04 * s, z] });
  k.add(sph(0.05 * s, 9, 5), c, { p: [x, y + 0.058 * s, z], s: [1, 0.42, 1] });
}

function cupcake(k, x, y, z, frost, s = 1) {
  k.add(cyl(0.06 * s, 0.045 * s, 0.07 * s, 12), (p, i) => (i % 2 ? '#f7d3dc' : P.white), { face: true, p: [x, y + 0.035 * s, z] });
  k.add(sph(0.062 * s, 9, 5), frost, { m: 'gloss', p: [x, y + 0.08 * s, z], s: [1, 0.55, 1] });
  k.add(sph(0.045 * s, 9, 5), frost, { m: 'gloss', p: [x, y + 0.11 * s, z], s: [1, 0.6, 1] });
  k.add(sph(0.025 * s, 6, 4), frost, { m: 'gloss', p: [x, y + 0.135 * s, z] });
  k.add(sph(0.02 * s, 6, 4), '#d62b45', { m: 'gloss', p: [x, y + 0.16 * s, z] });
}

function croissant(k, x, y, z, ry = 0, s = 1) {
  k.push(mat(x, y, z, 0, ry, 0, s));
  k.add(torus(0.07, 0.035, 6, 10, Math.PI * 0.95), P.bread, { p: [0, 0.03, 0], r: [-Math.PI / 2, 0, 0.1], s: [1, 1, 0.75] });
  k.add(sph(0.045, 8, 6), P.crust, { p: [0, 0.035, 0.065], s: [1.1, 0.8, 0.9] });
  for (const a of [0.6, 1.2, 1.9, 2.5]) k.add(torus(0.035, 0.006, 3, 6), P.score, { p: [Math.cos(a) * 0.07, 0.035, Math.sin(a) * 0.07 * 0.9], r: [0, -a, 0], s: [1, 1, 0.4] });
  k.pop();
}

function donut(k, x, y, z, icing, s = 1) {
  k.add(torus(0.055 * s, 0.03 * s, 6, 12), P.bread, { p: [x, y + 0.03 * s, z], r: [Math.PI / 2, 0, 0] });
  k.add(torus(0.055 * s, 0.031 * s, 6, 12), icing, { m: 'gloss', p: [x, y + 0.042 * s, z], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.6] });
  const r = rng(Math.round(x * 100 + z * 10));
  const spr = [P.mint, P.butter, P.white, P.lilac];
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, d = 0.055 * s;
    k.add(box(0.016 * s, 0.008, 0.006 * s), spr[i % 4], { p: [x + Math.cos(a) * d, y + 0.062 * s, z + Math.sin(a) * d], r: [0, r() * 3, 0] });
  }
}

function tart(k, x, y, z, berry, s = 1) {
  k.add(cyl(0.07 * s, 0.06 * s, 0.035 * s, 14), P.bread, { p: [x, y + 0.017 * s, z] });
  k.add(cyl(0.06 * s, 0.06 * s, 0.01, 14), P.cream, { p: [x, y + 0.036 * s, z] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add(sph(0.02 * s, 6, 4), berry, { m: 'gloss', p: [x + Math.cos(a) * 0.032 * s, y + 0.045 * s, z + Math.sin(a) * 0.032 * s] });
  }
  k.add(sph(0.021 * s, 6, 4), berry, { m: 'gloss', p: [x, y + 0.05 * s, z] });
}

function boule(k, x, y, z, r, seed = 1) {
  k.add(sph(r, 14, 8), (p) => lerpC(P.crust, P.bread, smooth(-r * 0.5, r * 0.6, p.y)), { p: [x, y + r * 0.62, z], s: [1, 0.68, 1] });
  const rr = rng(seed);
  const a0 = rr() * 3;
  for (let i = 0; i < 3; i++) {
    k.add(box(r * 1.1, 0.012, 0.022), P.score, { p: [x, y + r * 1.27, z], r: [0, a0 + (i * Math.PI) / 3, 0] });
  }
}

function baguette(k, x, y, z, len, r = 0.045, ry = 0, rz = 0) {
  k.push(mat(x, y, z, 0, ry, rz));
  k.add(new THREE.CapsuleGeometry(r, len, 3, 9), (p) => lerpC(P.crust, P.bread, smooth(-r, r, p.z)), { r: [0, 0, Math.PI / 2], s: [1, 1, 0.85] });
  for (let i = 0; i < 4; i++) {
    k.add(box(0.09, 0.01, 0.02), P.score, { p: [-len * 0.36 + i * len * 0.24, 0, r * 0.82], r: [Math.PI / 2, 0, 0.5] });
  }
  k.pop();
}

function pretzel(k, x, y, z, s = 1, ry = 0) {
  const pts = [[0, -0.1], [0.08, -0.08], [0.11, 0.0], [0.06, 0.07], [0.0, 0.03], [-0.03, -0.04], [-0.06, -0.1],
    [0.06, -0.1], [0.03, -0.04], [0.0, 0.03], [-0.06, 0.07], [-0.11, 0.0], [-0.08, -0.08]].map(([a, b], i) => V(a * s, 0.012 * Math.sin(i * 1.7) * s, b * s));
  k.push(mat(x, y, z, 0, ry, 0));
  k.add(tube(pts, 48, 0.022 * s, 6, true), P.crust, {});
  for (let i = 0; i < 7; i++) k.add(box(0.012, 0.012, 0.012), P.white, { p: [pts[i * 2].x, 0.022 * s, pts[i * 2].z] });
  k.pop();
}

function wallShelf(k, u0, u1, v, depth = 0.32) {
  k.add(rbox(u1 - u0, 0.055, depth, 0.02), P.honey, { p: [(u0 + u1) / 2, v, depth / 2 + 0.035] });
  for (const u of [u0 + 0.12, u1 - 0.12]) {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0.22, 0); sh.quadraticCurveTo(0.08, -0.04, 0, -0.2); sh.lineTo(0, 0);
    k.add(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false, curveSegments: 4 }), P.honeyDark,
      { p: [u - 0.02, v - 0.027, 0.035], r: [0, -Math.PI / 2, 0] });
  }
  k.rect((u0 + u1) / 2, v - 0.06, u1 - u0, 0.03, 0.35, { soft: 0.18, M: mat(0, 0, WALL_FX) });
}

// ---------------------------------------------------------------------------------------------
// Lamps (brass pendants on wall brackets) — returns the bulb's world position
// ---------------------------------------------------------------------------------------------

function lamp(k, wall, u, arm = 0.75, drop = 0.48) {
  let bulb;
  k.onWall(wall, () => {
    const vy = 3.3;
    k.add(rbox(0.14, 0.26, 0.04, 0.015), P.brass, { m: 'gloss', p: [u, vy, 0.055] });
    k.add(tube([V(u, vy - 0.05, 0.06), V(u, vy + 0.16, arm * 0.45), V(u, vy + 0.12, arm)], 14, 0.02, 6), P.brass, { m: 'gloss' });
    k.add(torus(0.07, 0.014, 5, 14, Math.PI * 1.6), P.brass, { m: 'gloss', p: [u, vy - 0.08, 0.2], r: [0, Math.PI / 2, 0.4] });
    const top = vy + 0.12, ly = top - drop;
    k.add(cyl(0.008, 0.008, drop - 0.05, 4), '#3b2a20', { p: [u, (top + ly + 0.05) / 2, arm] });
    k.add(cyl(0.045, 0.055, 0.07, 10), P.brass, { m: 'gloss', p: [u, ly + 0.02, arm] });
    const shade = [[0.33, -0.3], [0.325, -0.27], [0.3, -0.22], [0.22, -0.14], [0.12, -0.06], [0.07, -0.015], [0.001, 0]];
    k.add(lathe(shade, 22), (p) => lerpC('#b9782c', '#f0c160', smooth(-0.3, 0, p.y)), { m: 'gloss', p: [u, ly, arm] });
    k.add(lathe(shade.map(([r, y]) => [r * 0.96, y - 0.006]).reverse(), 22), '#ffe4a3', { m: 'glow', p: [u, ly, arm], ao: false });
    k.add(torus(0.33, 0.014, 5, 26), P.brass, { m: 'gloss', p: [u, ly - 0.3, arm], r: [Math.PI / 2, 0, 0] });
    k.add(sph(0.085, 12, 10), '#fff6d6', { m: 'glow', p: [u, ly - 0.27, arm], ao: false });
    bulb = k.wp(u, ly - 0.27, arm);
    // warm halo on the wall behind
    k.disc(u, ly - 0.1, 1.05, 0.33, { kind: 'light', color: '#ffb257', M: mat(0, 0, WALL_FX + 0.003) });
  });
  k.halo(bulb, 0.55, 0.55, '#ffc46a');
  k.floorGlow(bulb.x, bulb.z, 1.5, 0.5, '#ffb45c');
  return bulb;
}

// ---------------------------------------------------------------------------------------------
// Bunting with fairy lights, along a wall
// ---------------------------------------------------------------------------------------------

function bunting(k, wall, anchors, seed) {
  const r = rng(seed);
  const flagC = [P.pink, P.cream, P.mint, P.butter, P.coral, P.lilac];
  let fi = seed;
  k.onWall(wall, () => {
    const w = 0.16;
    for (let s = 0; s < anchors.length - 1; s++) {
      const [ua, va] = anchors[s], [ub, vb] = anchors[s + 1];
      const sag = 0.24;
      const at = (t) => V(ua + (ub - ua) * t, va + (vb - va) * t - sag * 4 * t * (1 - t), w);
      const pts = [];
      for (let i = 0; i <= 12; i++) pts.push(at(i / 12));
      k.add(tube(pts, 24, 0.008, 4), '#f6ead2');
      for (const a of [anchors[s], anchors[s + 1]]) k.add(sph(0.025, 6, 4), P.brass, { m: 'gloss', p: [a[0], a[1], w] });
      const n = Math.max(2, Math.round(Math.abs(ub - ua) / 0.27));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const p = at(t), p2 = at(t + 0.01);
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        const tri = new THREE.Shape();
        tri.moveTo(-0.1, 0); tri.lineTo(0.1, 0); tri.lineTo(0, -0.24); tri.lineTo(-0.1, 0);
        k.add(new THREE.ExtrudeGeometry(tri, { depth: 0.01, bevelEnabled: false }), flagC[fi++ % flagC.length],
          { p: [p.x, p.y, w - 0.005], r: [(r() - 0.5) * 0.3, 0, ang + (r() - 0.5) * 0.12] });
        // a fairy light between the flags
        const q = at(t + 0.5 / n);
        if (i < n - 1 || s === anchors.length - 2) k.add(ico(0.028, 0), i % 3 === 0 ? '#ffd27a' : i % 3 === 1 ? '#ffe9c2' : '#ffb7c8', { m: 'glow', p: [q.x, q.y - 0.03, w + 0.01], ao: false });
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Prop 2: the brick oven (back-left), with a glowing mouth
// ---------------------------------------------------------------------------------------------

function buildOven(k) {
  const ox = -2.95;
  let spot;
  k.at(ox, 0, IN, 0, () => {
    const D = 1.25;
    // tiled plinth
    k.add(rbox(2.0, 0.74, D, 0.04), P.cream, { p: [0, 0.37, D / 2] });
    const tileC = (i, j) => ((i + j) % 2 ? '#f6eedf' : '#86b3d6');
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) {
      const tu = -0.9 + i * 0.2, tv = 0.14 + j * 0.2;
      if (Math.abs(tu) < 0.55 && tv < 0.5) continue; // the log niche
      k.add(box(0.18, 0.18, 0.016), tileC(i, j), { p: [tu, tv, D + 0.008], m: 'gloss' });
      if ((i + j) % 2 === 0) k.add(box(0.06, 0.06, 0.006), '#f6eedf', { p: [tu, tv, D + 0.018], r: [0, 0, Math.PI / 4], m: 'gloss' });
    }
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      k.add(box(0.016, 0.18, 0.18), tileC(i, j + 1), { p: [1.008, 0.14 + j * 0.2, 0.12 + i * 0.2], m: 'gloss' });
    }
    // log niche
    k.add(box(1.0, 0.4, 0.02), '#3a2216', { p: [0, 0.27, D + 0.002] });
    k.add(box(1.08, 0.05, 0.06), P.honeyDark, { p: [0, 0.49, D + 0.02] });
    const logs = [[-0.3, 0.13], [0, 0.13], [0.3, 0.13], [-0.15, 0.27], [0.15, 0.27], [0, 0.4]];
    logs.forEach(([lx, ly], i) => {
      k.add(cyl(0.068, 0.068, 0.32, 10), (p, f) => (Math.abs(p.y) > 0.155 ? '#e6bd84' : i % 2 ? '#7c4c2c' : '#8f5a34'),
        { face: true, p: [lx, ly, D - 0.12], r: [Math.PI / 2, 0, 0] });
    });
    // top slab
    k.add(rbox(2.1, 0.09, D + 0.06, 0.03), '#e3cfac', { p: [0, 0.785, D / 2 + 0.01] });

    // brick dome: stacked rings of bricks, each ring offset by half a brick
    const R = 0.82, cz = 0.5, y0 = 0.83, rows = 7;
    for (let i = 0; i < rows; i++) {
      const ya = (i / rows) * R, yb = ((i + 1) / rows) * R;
      const ra = Math.sqrt(R * R - ya * ya), rb = Math.max(0.05, Math.sqrt(Math.max(0, R * R - yb * yb)));
      const seg = Math.max(6, Math.round(ra * 22));
      const rr = rng(40 + i);
      k.add(cyl(rb, ra, yb - ya - 0.012, seg), () => tint(rr() < 0.25 ? P.brickLight : P.terracotta, rr, 0.14),
        { face: true, p: [0, y0 + (ya + yb) / 2, cz], r: [0, (i % 2) * Math.PI / seg, 0], s: [1, 1, 0.68] });
    }
    k.add(sph(0.08, 10, 6), P.terracotta, { p: [0, y0 + R - 0.01, cz], s: [1, 0.5, 0.68] });
    // chimney up to the cap
    k.add(cyl(0.14, 0.15, 3.72 - (y0 + R - 0.1), 14), (p) => lerpC(P.copper, '#e5935a', 0.5 + p.y * 0.2), { m: 'gloss', p: [0, (3.72 + y0 + R - 0.1) / 2, 0.24] });
    for (const yy of [1.9, 2.6, 3.3]) k.add(torus(0.152, 0.02, 5, 16), P.brass, { m: 'gloss', p: [0, yy, 0.24], r: [Math.PI / 2, 0, 0] });

    // arched brick facade with the mouth
    const fz = 0.84, fd = 0.4, mhw = 0.33, mSpring = y0 + 0.28;
    const fac = archShape(0, y0 - 0.02, 0.62, y0 + 0.36);
    fac.holes.push(archShape(0, y0 + 0.02, mhw, mSpring, new THREE.Path()));
    k.add(new THREE.ExtrudeGeometry(fac, { depth: fd, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16 }),
      P.brickLight, { p: [0, 0, fz] });
    // voussoirs (wedge bricks) around the mouth + a cream keystone with a heart
    const nV = 9;
    for (let i = 0; i < nV; i++) {
      const a = (i / (nV - 1)) * Math.PI;
      const rad = mhw + 0.09;
      k.add(rbox(0.13, 0.17, 0.08, 0.02), i === 4 ? P.cream : tint(P.brick, rng(i + 3), 0.12),
        { p: [Math.cos(a) * rad, mSpring + Math.sin(a) * rad, fz + fd + 0.02], r: [0, 0, a - Math.PI / 2] });
    }
    for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
      k.add(rbox(0.17, 0.12, 0.07, 0.02), tint(P.brick, rng(j * 7 + s + 30), 0.12), { p: [s * (mhw + 0.09), y0 + 0.08 + j * 0.13, fz + fd + 0.015] });
    }
    k.add(new THREE.ShapeGeometry(heartShape(0.035), 6), '#e0607a', { p: [0, mSpring + mhw + 0.09, fz + fd + 0.065] });
    // the fire inside
    const mouth = archShape(0, y0 + 0.02, mhw, mSpring);
    k.add(new THREE.ShapeGeometry(mouth, 16), (p) => lerpC('#ffe08a', '#d8431f', smooth(y0 + 0.05, mSpring + mhw, p.y)), { m: 'glow', p: [0, 0, fz + 0.235], ao: false });
    k.add(box(0.6, 0.03, fd), '#4a2514', { p: [0, y0 + 0.035, fz + fd / 2] });
    for (const [fx, fh, fc] of [[-0.12, 0.2, '#ff9a3c'], [0.1, 0.24, '#ffb347'], [0, 0.3, '#ffd773'], [0.2, 0.14, '#ff8a3a'], [-0.22, 0.13, '#ffb347']]) {
      k.add(new THREE.ConeGeometry(0.06, fh, 8), fc, { m: 'glow', p: [fx, y0 + 0.08 + fh / 2, fz + 0.31], ao: false });
    }
    k.add(cyl(0.035, 0.035, 0.42, 8), '#3d2214', { p: [0, y0 + 0.07, fz + 0.33], r: [0, 0.3, Math.PI / 2] });
    k.add(cyl(0.03, 0.03, 0.38, 8), '#55301c', { p: [0.02, y0 + 0.07, fz + 0.37], r: [0, -0.35, Math.PI / 2] });

    spot = k.wp(0, mSpring - 0.06, fz + fd + 0.05);

    // a wooden peel leaning on the oven's right side
    k.push(mat(1.12, 0, 0.75, 0, 0, 0.18));
    k.add(cyl(0.02, 0.02, 1.15, 6), P.honeyLight, { p: [0, 0.95, 0] });
    k.add(rbox(0.3, 0.36, 0.025, 0.012), P.honey, { p: [0, 0.2, 0] });
    k.pop();
  });
  // baked shadows + the fire's glow on the floor
  k.floorShadow(ox, IN + 0.65, 2.05, 1.3, 0.6, 0.38);
  k.floorGlow(ox, IN + 2.1, 1.15, 0.55, '#ff7a2c');
  k.halo(spot.clone().add(V(0, 0.05, -0.15)), 0.75, 0.5, '#ff8f3a');
  k.onWall('back', () => {
    k.rect(ox, 1.0, 2.0, 0.4, 0.35, { soft: 0.35, M: mat(0, 0, WALL_FX) });
    // a little rack of wooden spoons, left of the chimney
    k.add(rbox(0.6, 0.06, 0.05, 0.02), P.honeyDark, { p: [-3.7, 2.35, 0.06] });
    const tools = [[-3.9, P.honeyLight], [-3.75, P.honey], [-3.6, '#c9c9c9'], [-3.47, P.honeyLight]];
    tools.forEach(([tu, c], i) => {
      k.add(cyl(0.012, 0.012, 0.36, 5), c, { p: [tu, 2.12, 0.1], m: i === 2 ? 'gloss' : 'main' });
      if (i === 2) k.add(sph(0.05, 8, 6), '#d8d8d8', { m: 'gloss', p: [tu, 1.89, 0.1], s: [0.8, 1.6, 0.8] });
      else k.add(sph(0.045, 8, 6), c, { p: [tu, 1.92, 0.1], s: [1, 1.4, 0.45] });
      k.add(torus(0.02, 0.006, 4, 8), P.brass, { m: 'gloss', p: [tu, 2.33, 0.1] });
    });
    k.rect(-3.7, 2.05, 0.55, 0.5, 0.15, { soft: 0.12, M: mat(0, 0, WALL_FX) });
  });
  return spot;
}

// ---------------------------------------------------------------------------------------------
// Back-wall shelves between the oven and the window, and an apple crate
// ---------------------------------------------------------------------------------------------

function buildJarShelves(k) {
  k.onWall('back', () => {
    const u0 = -1.85, u1 = -0.8;
    wallShelf(k, u0, u1, 1.6, 0.3);
    wallShelf(k, u0, u1, 2.22, 0.3);
    wallShelf(k, u0, u1, 2.84, 0.3);
    // jars
    jar(k, -1.68, 1.63, 0.2, 0.09, 0.26, P.white, P.brass, 1);
    jar(k, -1.45, 1.63, 0.2, 0.08, 0.2, P.pink, '#c0855a', 2);
    jar(k, -1.24, 1.63, 0.2, 0.085, 0.24, '#c99a5e', P.brass, 3);
    jar(k, -1.02, 1.63, 0.2, 0.07, 0.17, '#e04a5c', P.rose, 4);
    // books
    const bc = ['#c4475a', '#4f7fb0', '#e3a64a', '#6aa58a', '#9a5ba8'];
    bc.forEach((c, i) => {
      const h = 0.26 + (i % 3) * 0.04;
      k.add(rbox(0.06, h, 0.2, 0.01), c, { p: [-1.75 + i * 0.07, 2.25 + h / 2, 0.17] });
      k.add(box(0.062, 0.02, 0.15), P.butter, { p: [-1.75 + i * 0.07, 2.25 + h * 0.75, 0.2] });
    });
    k.add(rbox(0.06, 0.26, 0.2, 0.01), '#e07b5a', { p: [-1.38, 2.37, 0.17], r: [0, 0, -0.35] });
    // stacked cups
    for (let i = 0; i < 3; i++) {
      k.add(cyl(0.065, 0.05, 0.08, 12), i % 2 ? P.mint : P.white, { m: 'gloss', p: [-1.05, 2.29 + i * 0.07, 0.17] });
    }
    k.add(torus(0.03, 0.01, 4, 8), P.white, { m: 'gloss', p: [-0.98, 2.43, 0.17], r: [0, Math.PI / 2, 0] });
    // top shelf: cookie jar + trailing ivy
    jar(k, -1.05, 2.87, 0.17, 0.1, 0.2, '#b97a3f', P.rose, 5);
    potPlant(k, -1.6, 2.87, 0.16, 0.1, 0.15, 31, { leaves: 7 });
    ivy(k, -1.75, 2.92, 0.28, 0.75, 3, -0.06, 0.04);
    ivy(k, -1.5, 2.9, 0.3, 0.55, 5, 0.03, 0.05);
  });
  // apple crate below
  k.at(-1.3, 0, IN + 0.35, 0.15, () => {
    crate(k, 0.66, 0.3, 0.46);
    const r = rng(17);
    for (let i = 0; i < 9; i++) {
      const ax = -0.22 + (i % 3) * 0.22 + (r() - 0.5) * 0.04, az = -0.12 + Math.floor(i / 3) * 0.12;
      k.add(sph(0.075, 10, 8), i % 4 === 0 ? '#9cc94e' : '#d8323f', { m: 'gloss', p: [ax, 0.3 + (i % 2) * 0.03, az] });
      k.add(cyl(0.006, 0.006, 0.04, 4), '#5a3a22', { p: [ax, 0.38 + (i % 2) * 0.03, az] });
    }
  });
  k.floorShadow(-1.3, IN + 0.35, 0.68, 0.48, 0.55, 0.22);
}

function crate(k, w, h, d) {
  const c = P.honeyLight;
  k.add(box(w - 0.04, 0.03, d - 0.04), P.honeyDark, { p: [0, 0.03, 0] });
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const y = 0.06 + j * (h - 0.06) / 3 + (h - 0.06) / 6;
      k.add(box(w, (h - 0.06) / 3 - 0.025, 0.025), tint(c, rng(j + s + 5), 0.1), { p: [0, y, s * (d / 2 - 0.0125)] });
      k.add(box(0.025, (h - 0.06) / 3 - 0.025, d - 0.05), tint(c, rng(j - s + 9), 0.1), { p: [s * (w / 2 - 0.0125), y, 0] });
    }
    k.add(box(0.05, h, 0.05), P.honey, { p: [s * (w / 2 - 0.025), h / 2, d / 2 - 0.025] });
    k.add(box(0.05, h, 0.05), P.honey, { p: [s * (w / 2 - 0.025), h / 2, -d / 2 + 0.025] });
  }
}

// ---------------------------------------------------------------------------------------------
// Prop 1: the patisserie counter (back-right) with the big layered cake
// ---------------------------------------------------------------------------------------------

function buildCounterAndCake(k) {
  const cx = 3.05, W = 2.7, D = 0.9;
  let cakeSpot;
  k.at(cx, 0, IN, 0, () => {
    k.add(box(W - 0.06, 0.08, D - 0.08), '#1f3e40', { p: [0, 0.04, D / 2 - 0.02] });
    k.add(rbox(W, 0.4, D, 0.03), P.cab, { p: [0, 0.28, D / 2] });
    for (let i = -1; i <= 1; i++) {
      k.add(rbox(0.8, 0.26, 0.03, 0.012), P.cabPanel, { p: [i * 0.86, 0.28, D + 0.005] });
      k.add(new THREE.ShapeGeometry(heartShape(0.03), 6), P.brass, { p: [i * 0.86, 0.28, D + 0.022], m: 'gloss' });
    }
    // vitrine
    k.add(rbox(W + 0.04, 0.05, D + 0.02, 0.015), P.honey, { p: [0, 0.505, D / 2] });
    k.add(box(W - 0.1, 0.55, 0.03), '#f7dcd6', { p: [0, 0.8, 0.05] });
    for (const sx of [-1, 1]) for (const z of [0.05, D - 0.03]) {
      k.add(box(0.05, 0.55, 0.05), P.honey, { p: [sx * (W / 2 - 0.03), 0.805, z] });
    }
    k.add(box(W - 0.12, 0.03, 0.34), P.honeyLight, { p: [0, 0.75, 0.25] });
    // pastries: back tier (raised shelf)
    const icings = [P.pink, P.white, '#7a4a2a', P.mint, P.butter];
    for (let i = 0; i < 9; i++) donut(k, -1.12 + i * 0.28, 0.765, 0.22, icings[i % 5], 1.05);
    // front row on the vitrine floor
    const mac = [P.pink, P.mint, P.butter, P.lilac, '#f7b38c'];
    for (let i = 0; i < 6; i++) macaron(k, -1.2 + i * 0.1, 0.53, 0.68 - (i % 2) * 0.08, mac[i % 5], 1.05);
    for (let i = 0; i < 3; i++) cupcake(k, -0.5 + i * 0.17, 0.53, 0.62, [P.pink, P.white, P.lilac][i], 1.1);
    for (let i = 0; i < 3; i++) croissant(k, 0.15 + i * 0.2, 0.53, 0.64, 0.4 * (i - 1), 1.1);
    for (let i = 0; i < 3; i++) tart(k, 0.78 + i * 0.18, 0.53, 0.62, ['#d6283f', '#4a3fa8', '#e05a2a'][i], 1.1);
    // glass
    k.add(box(W - 0.06, 0.55, 0.012), '#e6f2ff', { m: 'glass', p: [0, 0.805, D - 0.03], ao: false });
    for (const sx of [-1, 1]) k.add(box(0.012, 0.55, D - 0.1), '#e6f2ff', { m: 'glass', p: [sx * (W / 2 - 0.03), 0.805, D / 2], ao: false });
    // top slab
    k.add(rbox(W + 0.12, 0.07, D + 0.08, 0.025), P.honey, { p: [0, 1.11, D / 2 + 0.02] });
    const topY = 1.145;

    // THE CAKE: three tiers on a cake stand
    const kx = -0.5, kz = 0.46;
    k.add(cyl(0.2, 0.24, 0.035, 22), P.white, { m: 'gloss', p: [kx, topY + 0.018, kz] });
    k.add(cyl(0.05, 0.08, 0.13, 14), P.white, { m: 'gloss', p: [kx, topY + 0.1, kz] });
    k.add(cyl(0.42, 0.4, 0.03, 28), P.white, { m: 'gloss', p: [kx, topY + 0.18, kz] });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      k.add(sph(0.03, 5, 3), P.white, { m: 'gloss', p: [kx + Math.cos(a) * 0.42, topY + 0.18, kz + Math.sin(a) * 0.42] });
    }
    const tiers = [[0.34, 0.22, P.pink], [0.25, 0.19, '#fde9d4'], [0.165, 0.16, P.pink]];
    let ty = topY + 0.195;
    const r = rng(5);
    tiers.forEach(([tr, th, tc], ti) => {
      k.add(cyl(tr, tr, th, 28), tc, { m: 'gloss', p: [kx, ty + th / 2, kz] });
      // icing on top with drips
      const icing = ti === 1 ? P.pink : P.white;
      k.add(cyl(tr + 0.008, tr + 0.008, 0.035, 28), icing, { m: 'gloss', p: [kx, ty + th - 0.012, kz] });
      const nd = Math.round(tr * 40);
      for (let i = 0; i < nd; i++) {
        const a = (i / nd) * Math.PI * 2 + ti;
        const L = 0.02 + r() * 0.06;
        k.add(new THREE.CapsuleGeometry(0.018, L, 2, 5), icing, { m: 'gloss', p: [kx + Math.cos(a) * (tr + 0.004), ty + th - 0.03 - L / 2, kz + Math.sin(a) * (tr + 0.004)] });
      }
      // piping at the base
      const np = Math.round(tr * 50);
      for (let i = 0; i < np; i++) {
        const a = (i / np) * Math.PI * 2;
        k.add(sph(0.026, 5, 4), ti === 1 ? P.rose : P.cream, { m: 'gloss', p: [kx + Math.cos(a) * tr, ty + 0.012, kz + Math.sin(a) * tr], s: [1, 0.8, 1] });
      }
      ty += th;
    });
    // cherries and a candle on top
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.add(sph(0.034, 10, 8), '#d4213b', { m: 'gloss', p: [kx + Math.cos(a) * 0.11, ty + 0.03, kz + Math.sin(a) * 0.11] });
      k.add(cyl(0.004, 0.004, 0.06, 3), '#4b7a32', { p: [kx + Math.cos(a) * 0.11, ty + 0.07, kz + Math.sin(a) * 0.11], r: [0, 0, 0.3] });
    }
    k.add(cyl(0.018, 0.018, 0.14, 8), (p) => (Math.floor((p.y + 0.07) / 0.028) % 2 ? P.white : P.rose), { face: true, p: [kx, ty + 0.07, kz] });
    k.add(sph(0.026, 8, 6), '#ffd36a', { m: 'glow', p: [kx, ty + 0.17, kz], s: [0.8, 1.5, 0.8], ao: false });
    cakeSpot = k.wp(kx, (topY + 0.2 + ty) / 2 + 0.05, kz);
    k.halo(k.wp(kx, ty + 0.17, kz), 0.16, 0.6, '#ffc35a');
    k.disc(kx, -kz, 0.38, 0.4, { soft: 0.12, M: mat(0, topY + 0.003, 0, -Math.PI / 2) });

    // a glass cloche with donuts
    const gx = 0.45;
    k.add(cyl(0.22, 0.24, 0.03, 20), P.white, { m: 'gloss', p: [gx, topY + 0.015, kz] });
    donut(k, gx - 0.08, topY + 0.03, kz, P.pink); donut(k, gx + 0.08, topY + 0.03, kz + 0.03, P.butter); donut(k, gx, topY + 0.08, kz - 0.02, P.mint);
    k.add(new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#e6f2ff', { m: 'glass', p: [gx, topY + 0.03, kz], s: [1, 1.15, 1], ao: false });
    k.add(sph(0.035, 8, 6), P.brass, { m: 'gloss', p: [gx, topY + 0.29, kz] });
    k.disc(gx, -kz, 0.24, 0.3, { soft: 0.1, M: mat(0, topY + 0.003, 0, -Math.PI / 2) });

    // a vintage brass till
    k.push(mat(1.02, topY, kz - 0.02));
    k.add(rbox(0.42, 0.2, 0.34, 0.03), P.brass, { m: 'gloss', p: [0, 0.1, 0] });
    k.add(rbox(0.4, 0.1, 0.18, 0.02), '#c48d34', { m: 'gloss', p: [0, 0.2, 0.06], r: [0.5, 0, 0] });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.add(cyl(0.02, 0.02, 0.025, 8), P.cream, { p: [-0.13 + i * 0.087, 0.255 + j * 0.03, 0.08 - j * 0.05], r: [0.5, 0, 0] });
    k.add(rbox(0.28, 0.14, 0.08, 0.02), P.brass, { m: 'gloss', p: [0, 0.3, -0.1] });
    k.add(box(0.2, 0.07, 0.01), '#2c3b38', { p: [0, 0.31, -0.055] });
    k.add(box(0.025, 0.025, 0.012), '#ffcf6a', { m: 'glow', p: [-0.05, 0.31, -0.049], ao: false });
    k.add(box(0.025, 0.025, 0.012), '#ffcf6a', { m: 'glow', p: [0.03, 0.31, -0.049], ao: false });
    k.add(cyl(0.012, 0.012, 0.16, 6), P.brass, { m: 'gloss', p: [0.24, 0.16, 0], r: [0, 0, Math.PI / 2] });
    k.add(sph(0.03, 8, 6), '#c4475a', { m: 'gloss', p: [0.33, 0.16, 0] });
    k.pop();
    k.disc(1.02, -(kz - 0.02), 0.26, 0.4, { soft: 0.12, sx: 1.1, sy: 0.9, M: mat(0, topY + 0.003, 0, -Math.PI / 2) });
  });
  k.floorShadow(cx, IN + D / 2 + 0.02, W + 0.05, D + 0.04, 0.6, 0.35);

  // on the wall above: two bread shelves and a chalkboard
  k.onWall('back', () => {
    const u0 = 3.15, u1 = 4.32;
    wallShelf(k, u0, u1, 1.95, 0.36);
    wallShelf(k, u0, u1, 2.62, 0.36);
    boule(k, 3.35, 1.98, 0.21, 0.13, 1);
    boule(k, 3.66, 1.98, 0.2, 0.15, 2);
    boule(k, 4.0, 1.98, 0.21, 0.12, 3);
    baguette(k, 3.55, 2.7, 0.18, 0.5, 0.045, 0, 0);
    baguette(k, 3.6, 2.69, 0.27, 0.48, 0.042, 0.08, 0);
    pretzel(k, 4.08, 2.66, 0.22, 1.1, 0.2);
    // tall basket of baguettes at the shelf end
    k.add(cyl(0.11, 0.09, 0.26, 12), (p) => (Math.floor((p.y + 0.13) / 0.043) % 2 ? '#c99a55' : '#a87638'), { face: true, p: [4.18, 2.78, 0.18] });
    baguette(k, 4.14, 3.0, 0.16, 0.34, 0.038, 0, 1.35);
    baguette(k, 4.22, 3.0, 0.2, 0.3, 0.036, 0.3, 1.75);
    // chalkboard
    k.add(rbox(0.86, 0.6, 0.05, 0.03), P.honey, { p: [2.45, 2.62, 0.06] });
    k.add(box(0.74, 0.48, 0.02), '#2d3f3a', { p: [2.45, 2.62, 0.09] });
    k.add(new THREE.ShapeGeometry(heartShape(0.08), 8), '#f6b7c3', { p: [2.24, 2.68, 0.101] });
    for (let i = 0; i < 3; i++) k.add(box(0.3 - i * 0.06, 0.018, 0.004), '#f3efe2', { p: [2.6, 2.75 - i * 0.09, 0.101] });
    k.add(new THREE.ShapeGeometry(starShape(0.05)), P.butter, { p: [2.27, 2.47, 0.101] });
    k.add(box(0.5, 0.012, 0.004), '#f3efe2', { p: [2.45, 2.44, 0.101] });
    k.rect(2.45, 2.6, 0.86, 0.6, 0.18, { soft: 0.1, M: mat(0.03, -0.04, WALL_FX) });
    k.rect(3.05, 1.2, 2.7, 0.1, 0.32, { soft: 0.3, oneSided: true, M: mat(0, 0, WALL_FX) });
  });
  return cakeSpot;
}

// ---------------------------------------------------------------------------------------------
// Prop 3: the left counter, with the sealed letter
// ---------------------------------------------------------------------------------------------

function buildLeftCounter(k) {
  let letterSpot;
  const uc = 0.3, L = 4.2, D = 0.78, topY = 0.95;
  k.onWall('left', () => {
    k.add(box(L - 0.1, 0.1, D - 0.08), P.cabDark, { p: [uc, 0.05, D / 2 - 0.02] });
    k.add(rbox(L, 0.78, D, 0.03), P.cab, { p: [uc, 0.49, D / 2] });
    for (let i = -2; i <= 2; i++) {
      const u = uc + i * 0.84;
      k.add(rbox(0.76, 0.2, 0.03, 0.012), P.cabPanel, { p: [u, 0.74, D + 0.005] });
      k.add(rbox(0.76, 0.44, 0.03, 0.012), P.cabPanel, { p: [u, 0.36, D + 0.005] });
      k.add(rbox(0.6, 0.3, 0.02, 0.012), P.cab, { p: [u, 0.36, D + 0.02] });
      k.add(sph(0.032, 10, 8), P.brass, { m: 'gloss', p: [u, 0.74, D + 0.035] });
      k.add(rbox(0.04, 0.12, 0.03, 0.012), P.brass, { m: 'gloss', p: [u + (i % 2 ? 0.28 : -0.28), 0.46, D + 0.035] });
    }
    k.add(rbox(L + 0.1, 0.07, D + 0.08, 0.025), P.honey, { p: [uc, topY - 0.035, D / 2 + 0.03] });
    // backsplash shadow
    k.rect(uc, topY + 0.05, L, 0.06, 0.35, { soft: 0.25, oneSided: true, M: mat(0, 0, WALL_FX) });
    const onTop = (u, w, r, s = 0.45) => k.disc(u, -w, r, s, { soft: r * 0.6, M: mat(0, topY + 0.003, 0, -Math.PI / 2) });

    // jars at the back end
    jar(k, 2.15, topY, 0.24, 0.1, 0.3, P.white, '#c0855a', 11);
    jar(k, 1.9, topY, 0.22, 0.085, 0.24, '#e9c77d', P.brass, 12);
    jar(k, 2.05, topY, 0.46, 0.07, 0.18, P.pink, P.rose, 13);
    onTop(2.05, 0.3, 0.22);
    // mixing bowl with a whisk
    k.add(lathe([[0.001, 0], [0.12, 0.005], [0.2, 0.06], [0.24, 0.16], [0.25, 0.2], [0.235, 0.2], [0.001, 0.04]], 20),
      (p) => (p.y > 0.1 && p.y < 0.14 ? P.rose : P.cream), { m: 'gloss', p: [1.25, topY, 0.4] });
    k.add(cyl(0.22, 0.22, 0.01, 18), '#fff6e2', { p: [1.25, topY + 0.15, 0.4] });
    k.add(cyl(0.014, 0.014, 0.26, 6), P.honeyLight, { p: [1.32, topY + 0.3, 0.42], r: [0.2, 0, -0.5] });
    for (let i = 0; i < 3; i++) k.add(torus(0.06, 0.004, 3, 10), '#dcdcdc', { m: 'gloss', p: [1.24, topY + 0.18, 0.4], r: [0.2, (i * Math.PI) / 3, -0.5], s: [0.6, 1.4, 1] });
    onTop(1.25, 0.4, 0.26, 0.5);
    // rolling pin + a little cutter
    k.add(cyl(0.045, 0.045, 0.36, 12), P.honeyLight, { p: [0.62, topY + 0.045, 0.45], r: [0, 0.2, Math.PI / 2] });
    for (const s of [-1, 1]) k.add(cyl(0.018, 0.018, 0.12, 8), P.honey, { p: [0.62 + s * 0.235, topY + 0.045, 0.45 - s * 0.045], r: [0, 0.2, Math.PI / 2] });
    k.add(new THREE.ExtrudeGeometry(heartShape(0.05), { depth: 0.03, bevelEnabled: false, curveSegments: 6 }), '#cfd6dc', { m: 'gloss', p: [0.7, topY + 0.03, 0.62], r: [-Math.PI / 2, 0, 0.4] });
    k.disc(0.62, -0.45, 0.2, 0.4, { soft: 0.1, sx: 1.4, sy: 0.4, M: mat(0, topY + 0.003, 0, -Math.PI / 2) });

    // THE LETTER: a sealed envelope standing in a little wooden holder
    k.push(mat(-0.4, topY, 0.4, 0, -0.45, 0));
    k.add(rbox(0.5, 0.06, 0.18, 0.02), P.honeyDark, { p: [0, 0.03, 0] });
    k.add(rbox(0.46, 0.12, 0.03, 0.012), P.honey, { p: [0, 0.1, -0.06] });
    k.push(mat(0, 0.28, 0.0, -0.18, 0, 0));
    k.add(box(0.48, 0.14, 0.008), P.white, { p: [0.02, 0.15, -0.012], r: [0, 0, 0.05] });     // the letter peeking out
    for (let i = 0; i < 3; i++) k.add(box(0.3, 0.008, 0.002), '#7c8db5', { p: [0.0, 0.18 - i * 0.03, -0.007], r: [0, 0, 0.05] });
    k.add(box(0.58, 0.38, 0.014), P.paper, { p: [0, 0, 0] });
    const flap = new THREE.Shape();
    flap.moveTo(-0.29, 0.19); flap.lineTo(0.29, 0.19); flap.lineTo(0, -0.04); flap.lineTo(-0.29, 0.19);
    k.add(new THREE.ShapeGeometry(flap), '#efd8ad', { p: [0, 0, 0.008] });
    const fold = new THREE.Shape();
    fold.moveTo(-0.29, -0.19); fold.lineTo(-0.04, 0.0); fold.lineTo(-0.06, 0.0); fold.lineTo(-0.29, -0.17); fold.lineTo(-0.29, -0.19);
    k.add(new THREE.ShapeGeometry(fold), '#e7cfa4', { p: [0, 0, 0.008] });
    k.add(new THREE.ShapeGeometry(fold), '#e7cfa4', { p: [0, 0, 0.008], s: [-1, 1, 1] });
    // stamp
    k.add(box(0.085, 0.1, 0.004), P.white, { p: [0.21, 0.12, 0.009] });
    k.add(box(0.065, 0.08, 0.004), '#7fb3d8', { p: [0.21, 0.12, 0.011] });
    k.add(new THREE.ShapeGeometry(heartShape(0.022), 5), '#f4a3b6', { p: [0.21, 0.12, 0.0135] });
    // red wax seal with a heart
    k.add(cyl(0.062, 0.066, 0.026, 16), '#c62d3e', { m: 'gloss', p: [0, -0.04, 0.02], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      k.add(sph(0.018, 6, 4), '#c62d3e', { m: 'gloss', p: [Math.cos(a) * 0.062, -0.04 + Math.sin(a) * 0.062, 0.02], s: [1, 1, 0.5] });
    }
    k.add(new THREE.ExtrudeGeometry(heartShape(0.03), { depth: 0.008, bevelEnabled: false, curveSegments: 5 }), '#e85466', { m: 'gloss', p: [0, -0.04, 0.032] });
    letterSpot = k.wp(0, 0, 0.03);
    k.pop();
    k.pop();
    onTop(-0.4, 0.4, 0.3, 0.5);
    k.halo(letterSpot, 0.32, 0.18, '#fff0c8');

    // a teapot and a little stack of plates at the front end
    k.push(mat(-1.3, topY, 0.4, 0, 0.6, 0));
    k.add(sph(0.14, 16, 12), P.mint, { m: 'gloss', p: [0, 0.13, 0], s: [1, 0.85, 1] });
    k.add(cyl(0.1, 0.11, 0.04, 14), P.mint, { m: 'gloss', p: [0, 0.025, 0] });
    k.add(cyl(0.07, 0.08, 0.04, 14), P.white, { m: 'gloss', p: [0, 0.25, 0] });
    k.add(sph(0.025, 8, 6), P.rose, { m: 'gloss', p: [0, 0.29, 0] });
    k.add(cyl(0.018, 0.032, 0.16, 8), P.mint, { m: 'gloss', p: [0.16, 0.16, 0], r: [0, 0, -0.9] });
    k.add(torus(0.065, 0.016, 6, 12, Math.PI * 1.2), P.mint, { m: 'gloss', p: [-0.14, 0.14, 0], r: [0, 0, Math.PI * 0.4] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.add(sph(0.022, 6, 5), P.white, { m: 'gloss', p: [Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12], s: [1, 1, 0.5], r: [0, -a, 0] });
    }
    k.pop();
    onTop(-1.3, 0.4, 0.18, 0.5);
    for (let i = 0; i < 4; i++) k.add(cyl(0.13, 0.1, 0.02, 18), i % 2 ? P.white : P.pink, { m: 'gloss', p: [-1.75, topY + 0.012 + i * 0.024, 0.35] });
    onTop(-1.75, 0.35, 0.14, 0.4);

    // wall shelf with spice tins + copper pans + a clock + a little plant shelf
    wallShelf(k, 0.9, 2.6, 1.72, 0.28);
    const tins = [P.rose, P.mint, P.butter, P.lilac, P.coral, P.white];
    tins.forEach((c, i) => {
      k.add(cyl(0.055, 0.055, 0.13, 12), c, { m: 'gloss', p: [1.05 + i * 0.13, 1.81, 0.16] });
      k.add(cyl(0.057, 0.057, 0.025, 12), P.brass, { m: 'gloss', p: [1.05 + i * 0.13, 1.885, 0.16] });
    });
    jar(k, 1.92, 1.75, 0.16, 0.08, 0.2, '#f1e4c5', '#c0855a', 14);
    jar(k, 2.12, 1.75, 0.16, 0.08, 0.16, '#7c4a2c', P.brass, 15);
    jar(k, 2.35, 1.75, 0.16, 0.09, 0.24, '#e8a0b4', P.brass, 16);

    k.add(cyl(0.018, 0.018, 1.7, 8), P.brass, { m: 'gloss', p: [1.75, 2.82, 0.12], r: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) k.add(cyl(0.012, 0.012, 0.1, 6), P.brass, { m: 'gloss', p: [1.75 + s * 0.8, 2.82, 0.07], r: [Math.PI / 2, 0, 0] });
    const pans = [[1.1, 0.2], [1.62, 0.16], [2.08, 0.13], [2.45, 0.1]];
    pans.forEach(([pu, pr]) => {
      const py = 2.72 - 0.2 - pr;
      k.add(torus(0.03, 0.007, 4, 10), P.brass, { m: 'gloss', p: [pu, 2.8, 0.13] });
      k.add(rbox(0.04, 0.22, 0.02, 0.01), '#a85a2e', { m: 'gloss', p: [pu, py + pr + 0.1, 0.12] });
      k.add(cyl(pr, pr * 0.9, 0.06, 20), (p) => (p.y > 0.025 ? P.copperIn : P.copper), { m: 'gloss', p: [pu, py, 0.11], r: [Math.PI / 2, 0, 0] });
      k.add(torus(pr, 0.012, 5, 20), P.copperIn, { m: 'gloss', p: [pu, py, 0.14] });
    });
    k.rect(1.75, 2.35, 1.6, 0.65, 0.16, { soft: 0.18, M: mat(0.03, -0.05, WALL_FX) });

    // clock
    k.add(cyl(0.26, 0.26, 0.04, 28), P.cream, { p: [-1.0, 2.95, 0.07], r: [Math.PI / 2, 0, 0] });
    k.add(torus(0.27, 0.035, 8, 28), P.honey, { p: [-1.0, 2.95, 0.08] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add(sph(i % 3 ? 0.012 : 0.02, 6, 4), i % 3 ? P.honeyDark : P.rose, { p: [-1.0 + Math.cos(a) * 0.2, 2.95 + Math.sin(a) * 0.2, 0.095] });
    }
    k.add(box(0.025, 0.15, 0.01), '#3b2a20', { p: [-1.0 + 0.04, 2.95 + 0.06, 0.1], r: [0, 0, -0.6] });
    k.add(box(0.02, 0.2, 0.01), '#3b2a20', { p: [-1.0 - 0.05, 2.95 + 0.07, 0.105], r: [0, 0, 0.7] });
    k.add(sph(0.02, 6, 4), P.brass, { m: 'gloss', p: [-1.0, 2.95, 0.11] });
    k.disc(-0.97, 2.91, 0.3, 0.22, { soft: 0.1, M: mat(0, 0, WALL_FX) });

    // plant shelf with trailing ivy
    wallShelf(k, -2.2, -1.6, 2.2, 0.26);
    potPlant(k, -1.9, 2.23, 0.14, 0.1, 0.16, 41, { leaves: 9 });
    ivy(k, -2.02, 2.26, 0.25, 0.85, 7, -0.06, 0.05);
    ivy(k, -1.78, 2.26, 0.26, 0.6, 9, 0.05, 0.04);

    // a framed picture above the oven corner: hills at sunset
    k.add(rbox(0.62, 0.5, 0.05, 0.02), P.honey, { p: [3.55, 2.45, 0.06] });
    k.add(box(0.52, 0.4, 0.01), '#f6c48d', { p: [3.55, 2.45, 0.088] });
    k.add(cyl(0.07, 0.07, 0.01, 14), '#fff0b5', { p: [3.62, 2.52, 0.092], r: [Math.PI / 2, 0, 0] });
    k.add(new THREE.CircleGeometry(0.32, 16, 0, Math.PI), '#8cc58f', { p: [3.42, 2.25, 0.095], s: [1, 0.45, 1] });
    k.add(new THREE.CircleGeometry(0.3, 16, 0, Math.PI), '#5ea57a', { p: [3.7, 2.25, 0.1], s: [0.9, 0.35, 1] });
    k.rect(3.57, 2.41, 0.62, 0.5, 0.18, { soft: 0.1, M: mat(0, 0, WALL_FX) });
  });
  k.floorShadow(IN + D / 2 + 0.02, -uc, D + 0.04, L + 0.05, 0.6, 0.35);
  return letterSpot;
}

// ---------------------------------------------------------------------------------------------
// Prop 4: the flour sack (front-left), with a little spill
// ---------------------------------------------------------------------------------------------

function buildFlourSack(k) {
  const x = -3.4, z = 3.05;
  let spot;
  k.push(mat(x, 0, z, 0, 0.25, 0, 1.22));
  {
    const prof = [[0.001, 0], [0.3, 0.005], [0.37, 0.06], [0.4, 0.2], [0.38, 0.36], [0.31, 0.5], [0.2, 0.6], [0.15, 0.64], [0.17, 0.68], [0.25, 0.74], [0.27, 0.77], [0.24, 0.78], [0.001, 0.7]];
    k.add(lathe(prof, 20), (p) => {
      const y = p.y;
      if (y > 0.24 && y < 0.3) return '#5f86c0';
      if (y > 0.32 && y < 0.345) return '#5f86c0';
      return lerpC('#c9ab76', '#e8d3a4', smooth(0, 0.6, y));
    }, { s: [1, 1, 0.88], vary: 0.06 });
    k.add(sph(0.23, 14, 8), P.white, { p: [0, 0.72, 0], s: [1, 0.4, 0.88] });
    k.add(torus(0.155, 0.02, 6, 18), '#8a5a2e', { p: [0, 0.63, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.88, 1] });
    k.add(tube([V(0.13, 0.62, 0.06), V(0.2, 0.55, 0.12), V(0.21, 0.46, 0.12)], 8, 0.012, 4), '#8a5a2e');
    k.add(tube([V(0.12, 0.62, 0.09), V(0.14, 0.52, 0.2), V(0.11, 0.44, 0.24)], 8, 0.012, 4), '#8a5a2e');
    // a label with a wheat ear, facing the camera
    k.push(mat(0, 0.4, 0, 0, Math.PI / 4 - 0.25, 0));
    k.add(rbox(0.3, 0.2, 0.03, 0.012), P.paper, { p: [0, 0, 0.35], r: [-0.12, 0, 0] });
    for (let i = 0; i < 5; i++) {
      for (const s of [-1, 1]) k.add(sph(0.022, 6, 4), P.butter, { p: [s * 0.022, -0.06 + i * 0.03, 0.372], s: [0.7, 1.3, 0.5], r: [0, 0, s * 0.5] });
    }
    k.add(box(0.008, 0.16, 0.004), '#b2862e', { p: [0, -0.02, 0.37] });
    k.pop();
    spot = k.wp(0, 0.42, 0);
  }
  k.pop();
  // spill: soft flour drifts and a tipped scoop
  const r = rng(23);
  const drifts = [[-2.95, 3.3, 0.28], [-2.72, 3.05, 0.17], [-3.05, 3.6, 0.15], [-2.6, 3.42, 0.1]];
  for (const [dx, dz, dr] of drifts) {
    k.add(sph(dr, 14, 6), P.white, { p: [dx, 0, dz], s: [1, 0.12, 0.8 + r() * 0.3], r: [0, r() * 3, 0], ao: false });
  }
  for (let i = 0; i < 10; i++) {
    k.add(sph(0.025, 6, 4), P.white, { p: [-2.6 + r() * 0.5, 0.0, 2.9 + r() * 0.7], s: [1, 0.4, 1], ao: false });
  }
  k.at(-2.75, 0.06, 3.32, 0.8, () => {
    k.add(cyl(0.07, 0.06, 0.16, 12, true), '#cfd6dc', { m: 'gloss', r: [0, 0, Math.PI / 2 - 0.15] });
    k.add(cyl(0.065, 0.065, 0.01, 12), '#b7bec4', { m: 'gloss', p: [-0.08, 0.01, 0], r: [0, 0, Math.PI / 2 - 0.15] });
    k.add(cyl(0.016, 0.016, 0.16, 6), P.honeyLight, { p: [-0.16, 0.02, 0], r: [0, 0, Math.PI / 2 - 0.1] });
  });
  k.floorBlob(x, z, 0.46, 0.65, { soft: 0.34, sy: 0.9 });
  k.floorBlob(-2.75, 3.32, 0.12, 0.35, { soft: 0.08 });
  return spot;
}

// ---------------------------------------------------------------------------------------------
// Prop 5: the bread basket (right edge), on a crate
// ---------------------------------------------------------------------------------------------

function buildBreadBasket(k) {
  const x = 3.7, z = 0.6;
  let spot;
  k.at(x, 0, z, -0.35, () => {
    crate(k, 0.86, 0.32, 0.64);
    k.add(box(0.8, 0.03, 0.58), P.honeyDark, { p: [0, 0.32, 0] });
    k.push(mat(0, 0.335, 0, 0, 0, 0, 1, 1, 0.78));
    // wicker: stacked rings in two tones + a rim + a handle
    k.add(cyl(0.3, 0.3, 0.03, 20), '#a87638', { p: [0, 0.015, 0] });
    for (let i = 0; i < 6; i++) {
      const rr = 0.31 + i * 0.016;
      k.add(torus(rr, 0.024, 6, 24), i % 2 ? '#c99a55' : '#ad7c3d', { p: [0, 0.03 + i * 0.042, 0], r: [Math.PI / 2, 0, 0], vary: 0.12, seed: i });
    }
    k.add(torus(0.4, 0.032, 6, 26), '#b98443', { p: [0, 0.28, 0], r: [Math.PI / 2, 0, 0] });
    k.add(torus(0.4, 0.025, 6, 20, Math.PI), '#b98443', { p: [0, 0.28, 0], r: [0, 0.3, 0] });
    // gingham cloth draped over the rim
    const cloth = new THREE.PlaneGeometry(0.88, 0.88, 10, 10);
    const cp = cloth.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const a = cp.getX(i), b = cp.getY(i);
      const d = Math.max(Math.abs(a), Math.abs(b));
      cp.setZ(i, 0.02 - Math.max(0, d - 0.3) * 1.3 - (d < 0.3 ? 0.06 * (1 - d / 0.3) : 0));
    }
    cloth.computeVertexNormals();
    k.add(cloth, (p) => ((Math.floor((p.x + 0.44) / 0.088) + Math.floor((p.y + 0.44) / 0.088)) % 2 ? '#f2879b' : '#fff0ec'),
      { face: true, p: [0, 0.27, 0], r: [-Math.PI / 2, 0, Math.PI / 4] });
    k.pop();
    // breads
    baguette(k, -0.05, 0.6, -0.08, 0.62, 0.05, 0.2, 0.75);
    baguette(k, 0.08, 0.58, 0.02, 0.58, 0.048, -0.3, 0.6);
    baguette(k, -0.12, 0.52, 0.12, 0.5, 0.045, 0.7, 0.35);
    boule(k, 0.12, 0.36, -0.1, 0.13, 4);
    boule(k, 0.16, 0.36, 0.14, 0.11, 6);
    croissant(k, -0.2, 0.39, 0.0, 0.8, 1.3);
    spot = k.wp(0, 0.5, 0);
  });
  k.floorShadow(x, z, 0.9, 0.66, 0.6, 0.28);
  return spot;
}

// ---------------------------------------------------------------------------------------------
// Little extras on the open sides
// ---------------------------------------------------------------------------------------------

function buildExtras(k) {
  // a chalk A-frame sign on the right
  k.at(3.85, 0, -1.45, 0.62, () => {
    for (const s of [-1, 1]) {
      k.push(mat(0, 0, s * 0.11, s * 0.18, 0, 0));
      k.add(rbox(0.5, 0.7, 0.035, 0.015), P.honey, { p: [0, 0.35, 0] });
      k.add(box(0.42, 0.56, 0.01), '#2d3f3a', { p: [0, 0.37, s * 0.02] });
      k.pop();
    }
    // chalk drawing on the side facing the room: a cupcake
    k.push(mat(0, 0, 0.11, 0.18, 0, 0));
    k.add(new THREE.ShapeGeometry(heartShape(0.05), 6), P.pink, { p: [0.1, 0.54, 0.027] });
    k.add(box(0.12, 0.08, 0.004), '#f6e7d3', { p: [-0.06, 0.28, 0.027] });
    k.add(new THREE.CircleGeometry(0.075, 12, 0, Math.PI), '#f6b7c3', { p: [-0.06, 0.32, 0.027] });
    for (let i = 0; i < 2; i++) k.add(box(0.26 - i * 0.08, 0.016, 0.004), '#f3efe2', { p: [0, 0.16 - i * 0.05, 0.027] });
    k.pop();
  });
  k.floorShadow(3.85, -1.45, 0.3, 0.55, 0.5, 0.2);

  // back-right corner plant
  bigPlant(k, 4.05, -2.75, 61);

  // front-right: a little galvanised bucket of daisies and two small pots
  k.at(3.75, 0, 3.6, 0.3, () => {
    k.add(cyl(0.2, 0.16, 0.3, 16), (p) => (p.y > 0.12 ? '#9fb3bd' : '#88a0ab'), { m: 'gloss', p: [0, 0.15, 0] });
    k.add(torus(0.2, 0.012, 4, 18), '#c5d2d8', { m: 'gloss', p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0] });
    const r = rng(71);
    for (let i = 0; i < 11; i++) {
      const a = r() * Math.PI * 2, d = r() * 0.12, h = 0.38 + r() * 0.16;
      const fx = Math.cos(a) * d, fz = Math.sin(a) * d;
      k.add(cyl(0.006, 0.006, h - 0.25, 4), '#4c8c3e', { p: [fx, 0.25 + (h - 0.25) / 2, fz] });
      k.add(cyl(0.05, 0.05, 0.012, 10), P.white, { p: [fx, h, fz], r: [r() * 0.5, 0, r() * 0.5] });
      k.add(sph(0.02, 6, 4), P.butter, { p: [fx, h + 0.01, fz] });
    }
    for (let i = 0; i < 6; i++) k.add(ico(1, 0), P.leaf[i % 4], { p: [Math.cos(i) * 0.12, 0.33, Math.sin(i) * 0.12], r: [0, -i, 0.6], s: [0.09, 0.02, 0.05] });
  });
  k.floorBlob(3.75, 3.6, 0.21, 0.55, { soft: 0.16 });
  potPlant(k, 4.15, 0, 3.15, 0.11, 0.16, 81, { flowers: P.coral, leaves: 8 });
  k.floorBlob(4.15, 3.15, 0.12, 0.5, { soft: 0.1 });
  potPlant(k, 3.35, 0, 3.95, 0.1, 0.14, 82, { leaves: 9 });
  k.floorBlob(3.35, 3.95, 0.11, 0.5, { soft: 0.1 });

  // a low wooden stool with a folded gingham towel, front-left near the counter end
  k.at(-3.75, 0, 1.95, 0.4, () => {
    k.add(cyl(0.2, 0.2, 0.06, 18), P.honey, { p: [0, 0.44, 0] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.add(cyl(0.022, 0.026, 0.44, 6), P.honeyDark, { p: [Math.cos(a) * 0.13, 0.21, Math.sin(a) * 0.13], r: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12] });
    }
    k.add(torus(0.12, 0.012, 4, 16), P.honeyDark, { p: [0, 0.18, 0], r: [Math.PI / 2, 0, 0] });
    k.add(rbox(0.26, 0.05, 0.2, 0.02), (p) => ((Math.floor((p.x + 0.13) / 0.05) + Math.floor((p.z + 0.1) / 0.05)) % 2 ? P.pink : P.white), { face: true, p: [0, 0.495, 0] });
  });
  k.floorBlob(-3.75, 1.95, 0.22, 0.45, { soft: 0.15 });
}

// ---------------------------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------------------------

export function createBakery() {
  const k = new Kit();

  buildBase(k);
  buildRug(k);
  buildWall(k, 'back');
  buildWall(k, 'left');
  buildWindow(k);

  const oven = buildOven(k);
  buildJarShelves(k);
  const cake = buildCounterAndCake(k);
  const letter = buildLeftCounter(k);
  const sack = buildFlourSack(k);
  const basket = buildBreadBasket(k);
  buildExtras(k);

  lamp(k, 'left', 0.0);          // over the left counter (z = 0)
  lamp(k, 'back', 1.6);          // between the window and the cake
  lamp(k, 'left', -2.55);        // over the flour corner (z = 2.55)

  bunting(k, 'back', [[-4.2, 3.55], [-1.9, 3.55], [0.4, 3.55], [2.5, 3.55], [4.35, 3.55]], 1);
  bunting(k, 'left', [[-4.3, 3.55], [-2.1, 3.55], [0.1, 3.55], [2.2, 3.55], [4.2, 3.55]], 4);

  // ------------------------------------------------------------------ materials & merge
  const group = new THREE.Group();
  group.name = 'bakery';

  const materials = {
    main: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
    glass: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false,
    }),
    shade: new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }),
    light: new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }),
  };
  const order = { main: 0, gloss: 0, glow: 0, shade: 1, glass: 2, light: 3 };

  for (const name of ['main', 'gloss', 'glow', 'shade', 'glass', 'light']) {
    const list = k.b[name];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) throw new Error(`bakery: could not merge ${name}`);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, materials[name]);
    mesh.name = `bakery-${name}`;
    mesh.renderOrder = order[name];
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = name === 'main' || name === 'gloss';
    group.add(mesh);
  }

  group.userData.spots = [cake, oven, letter, sack, basket].map((p) => ({
    x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
  }));
  group.userData.walkable = { minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4 };
  return group;
}

export default createBakery;
