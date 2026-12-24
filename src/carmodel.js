// Prosedürel araç modelleri: gövde kesitleri boyunca "loft" ile üretilir.
import * as THREE from 'three';
import { clamp, lerp } from './physics.js';

export function mergeGeoms(list) {
  const pos = [], nor = [], col = [];
  for (const { g, m, c } of list) {
    const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m);
    const cc = new THREE.Color(c === undefined ? 0xffffff : c), P = q.attributes.position, N = q.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(cc.r, cc.g, cc.b); }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return o;
}
export const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

const keys = (k, t) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return lerp(k[i - 1][1], k[i][1], u * u * (3 - 2 * u) * 0.5 + u * 0.5); }
  return k[k.length - 1][1];
};
const soft = (k, t) => { let s = 0; for (let i = -3; i <= 3; i++) s += keys(k, clamp(t + i * .009 * Math.min(1, Math.min(t, 1 - t) / .03), 0, 1)); return s / 7; };
const W0 = [[0, .84], [.05, .95], [.22, 1], [.5, .965], [.78, 1], [.92, .94], [.97, .86], [1, .72]];
// deck: motor kaputu/bagaj yüksekliği, gh: [arka cam altı, tavan arkası, tavan önü, ön cam altı, tavan yüksekliği, kabin genişliği]
const BODY = {
  hatch: { deck: [[0, .78], [.03, .97], [.5, .95], [.70, .93], [.9, .78], [.97, .66], [1, .5]], gh: [.02, .13, .50, .72, 1.43, .87] },
  sedan: { deck: [[0, .8], [.03, .98], [.2, .99], [.68, .94], [.9, .8], [.97, .67], [1, .5]], gh: [.14, .30, .50, .70, 1.41, .85] },
  coupe: { deck: [[0, .74], [.03, .93], [.2, .92], [.66, .87], [.9, .71], [.97, .6], [1, .46]], gh: [.07, .32, .48, .68, 1.27, .83] },
  gt: { deck: [[0, .74], [.03, .94], [.22, .94], [.62, .90], [.88, .74], [.97, .6], [1, .44]], gh: [.06, .28, .42, .61, 1.27, .80] },
  muscle: { deck: [[0, .8], [.02, .99], [.2, 1.0], [.62, .97], [.9, .87], [.98, .76], [1, .56]], gh: [.10, .30, .43, .61, 1.35, .82] },
  super: { deck: [[0, .8], [.03, .94], [.3, .90], [.6, .78], [.74, .71], [.9, .57], [.98, .45], [1, .38]], gh: [.12, .42, .54, .77, 1.14, .78] },
  race: { deck: [[0, .66], [.04, .76], [.35, .72], [.6, .62], [.75, .56], [.92, .42], [1, .24]], gh: [.12, .42, .52, .70, 1.05, .56] },
};

function loft(stations, ring, classify, caps) {
  // stations: her biri ring uzunluğunda [x,y,z] dizisi
  const pos = [], groups = {}, n = stations.length;
  for (const s of stations) for (const p of s) pos.push(...p);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < ring - 1; j++) {
    const m = classify(i, j); if (m < 0) continue; const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1;
    (groups[m] ||= []).push(a, b, c, b, d, c);
  }
  if (caps) for (const e of [0, n - 1]) {
    const s = stations[e], base = pos.length / 3; let cy = 0; for (const p of s) cy += p[1] / ring;
    for (const p of s) pos.push(...p); pos.push(0, cy, s[0][2]);
    for (let j = 0; j < ring; j++) { const a = base + j, b = base + (j + 1) % ring; (groups[0] ||= []).push(...(e ? [a, b, base + ring] : [a, base + ring, b])); }
  }
  const g = new THREE.BufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const k of Object.keys(groups)) { g.addGroup(idx.length, groups[k].length, +k); for (const v of groups[k]) idx.push(v); }
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

let shared;
function sharedMats() {
  if (shared) return shared;
  shared = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0e12, roughness: 0.04, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.3, side: THREE.DoubleSide }),
    black: new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.75, side: THREE.DoubleSide }),
    lamp: new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, roughness: 0.08, metalness: 0.6, clearcoat: 1, emissive: 0xfff2d8, emissiveIntensity: 0.25 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc3c8ce, roughness: 0.28, metalness: 0.9 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x77797c, roughness: 0.4, metalness: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.15, metalness: 1 }),
  };
  return shared;
}

const wheelGeo = {};
function wheelGeoms(R) {
  if (wheelGeo[R]) return wheelGeo[R];
  const w = 0.12, r = R * 0.68;
  const pts = [[r, -w], [R * .93, -w], [R * .985, -w * .82], [R, -w * .5], [R, w * .5], [R * .985, w * .82], [R * .93, w], [r, w]].map((p) => new THREE.Vector2(...p));
  const tyre = new THREE.LatheGeometry(pts, 36).rotateZ(-Math.PI / 2);
  const lip = new THREE.LatheGeometry([[r * 1.01, w * 1.0], [r * .93, w * .98], [r * .9, w * .4], [r * .9, -w * .9]].map((p) => new THREE.Vector2(...p)), 36).rotateZ(-Math.PI / 2);
  const parts = [{ g: lip }];
  for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) {
    const a = (i / 5) * Math.PI * 2 + o, len = r * 0.86;
    parts.push({ g: new THREE.BoxGeometry(0.03, len, 0.032), m: new THREE.Matrix4().makeRotationX(a).multiply(mat4(w * .72, len / 2 + .02, 0, 0, 0, 0.06)) });
  }
  parts.push({ g: new THREE.CylinderGeometry(.045, .055, .05, 14).rotateZ(-Math.PI / 2), m: mat4(w * .74, 0, 0) });
  return (wheelGeo[R] = { tyre, rim: mergeGeoms(parts), disc: new THREE.CylinderGeometry(R * .5, R * .5, .025, 28).rotateZ(Math.PI / 2) });
}

/** Araç modelini kurar. Yerel eksen: +z ileri, +x sol, orijin ağırlık merkezinin yerdeki izdüşümü. */
export function buildCar(car, color, { ghost = false } = {}) {
  const M = sharedMats(), B = BODY[car.body], len = car.len, hw = car.wid / 2, R = car.R;
  const lf = car.L * (1 - car.fw), lr = car.L * car.fw, zc = (lf - lr) / 2 + 0.02;
  const paint = new THREE.MeshPhysicalMaterial({ color: color ?? car.color, metalness: 0.12, roughness: 0.42, envMapIntensity: .7, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
  const setPaint = (c) => { paint.color.set(c); const h = {}; paint.color.getHSL(h); if (h.s > .3) paint.color.setHSL(h.h, Math.min(1, h.s * 1.15), h.l * .82); }; setPaint(color ?? car.color);
  const tail = new THREE.MeshStandardMaterial({ color: 0x7a0808, emissive: 0xff1208, emissiveIntensity: 0.25, roughness: 0.25 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const add = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = false; body.add(o); return o; };

  const Ra = R * 1.17, N = 132, SIDE = 7, CURVE = 5, TOP = 4, H = SIDE + CURVE + TOP, ring = 2 * H + 1;
  const floorY = car.body === 'race' ? 0.09 : 0.17;
  const zAt = (t) => zc + (t - .5) * len;
  const archTop = (z, r) => { let y = 0; for (const wz of [lf, -lr]) { const d = Math.abs(z - wz); if (d < r) y = Math.max(y, R + Math.sqrt(r * r - d * d)); } return y; };
  const st = [], ts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = zAt(t), w = hw * soft(W0, t), yd = soft(B.deck, t);
    const yb = Math.max(floorY + (t > .97 ? (t - .97) * 2 : 0) + (t < .05 ? (.05 - t) * 3 : 0), archTop(z, Ra));
    const yf = Math.max(yd, archTop(z, Ra + .075)), ys = Math.max(yf - .13, yb + .02);
    const flare = archTop(z, Ra + .14) > 0 ? .018 : 0, half = [];
    for (let j = 0; j < SIDE; j++) {
      const y = lerp(yb, ys, j / (SIDE - 1)), rel = (y - floorY) / Math.max(ys - floorY, .1);
      half.push([(w + flare) * (1 - .10 * (rel - .55) ** 2 - (rel > .62 && rel < .72 ? .008 : 0)), y]);
    }
    const x0 = half[SIDE - 1][0], xi = w * .74;
    for (let j = 1; j <= CURVE; j++) { const a = (j / CURVE) * Math.PI / 2; half.push([xi + (x0 - xi) * Math.cos(a), ys + (yf - ys) * Math.sin(a)]); }
    for (let j = 1; j <= TOP; j++) { const u = j / TOP; half.push([xi * (1 - u), lerp(yf, yd + .022, Math.min(1, u * 1.6))]); }
    const r = half.map(([x, y]) => [x, y, z]); half.pop(); r.push(...half.reverse().map(([x, y]) => [-x, y, z]));
    // ring: sol alttan sağ alta; r uzunluğu 2H-1
    st.push(r); ts.push(t);
  }
  const rl = st[0].length, mid = (rl - 1) / 2;
  const hl = car.body === 'race' || car.body === 'super' ? [.885, .955] : car.body === 'muscle' ? [.945, .985] : [.915, .97];
  const shell = loft(st, rl, (i, j) => {
    const t = ts[i], jj = j < mid ? j : rl - 2 - j; // her iki yan için simetrik
    if (t > hl[0] && t < hl[1] && jj >= SIDE - 1 && jj < SIDE + 3) return 1;
    if (jj < 1) return 2;
    return 0;
  }, true);
  const lampMat = M.lamp.clone();
  add(shell, [paint, lampMat, M.black]);

  // Kabin
  const [g0, g1, g2, g3, hy, gw] = B.gh, gs = [], gt = [], GN = 56, tb = lerp(g1, g2, car.body === 'super' || car.body === 'race' ? -.05 : .28);
  for (let i = 0; i <= GN; i++) {
    const t = lerp(g0, g3, i / GN), yd = keys(B.deck, t) - .02;
    const prof = (q) => q < g1 ? Math.sin(clamp((q - g0) / (g1 - g0), 0, 1) * Math.PI / 2) ** .92 : q > g2 ? Math.sin(clamp((g3 - q) / (g3 - g2), 0, 1) * Math.PI / 2) ** 1.05 : 1;
    const f = prof(t), y1 = lerp(yd, hy, f), wb = hw * gw * lerp(.93, 1, Math.min(1, f * 2)) * (t < g1 ? lerp(.86, 1, (t - g0) / (g1 - g0)) : 1), wr = wb - (y1 - yd) * .36, half = [];
    for (let j = 0; j <= 3; j++) half.push([lerp(wb, wr, j / 3 * .93), lerp(yd, y1 - .055 * f, j / 3)]);
    half.push([wr * .93, y1 - .018 * f], [wr * .8, y1 - .004 * f], [wr * .4, y1 + .012 * f], [0, y1 + .016 * f]);
    const r = half.map(([x, y]) => [x, y, zAt(t)]); half.pop(); r.push(...half.reverse().map(([x, y]) => [-x, y, zAt(t)])); gs.push(r); gt.push(t);
  }
  const gl = gs[0].length, gm = (gl - 1) / 2;
  add(loft(gs, gl, (i, j) => {
    const t = gt[i], jj = j < gm ? j : gl - 2 - j;
    if (jj >= 5) return t > g1 - .012 && t < g2 + .008 ? 0 : 1;
    if (jj >= 3) return 0;
    if (Math.abs(t - tb) < .011 || t < g0 + (g1 - g0) * .42) return 0;
    return 1;
  }), [paint, M.glass]);

  // Alt gövde ve jant yuvaları
  add(new THREE.BoxGeometry(car.wid * .72, .3, len * .9), M.black).position.set(0, floorY + .17, zc);
  add(new THREE.BoxGeometry(car.wid * .9, .02, len * .93), M.black).position.set(0, floorY + .01, zc);
  for (const z of [lf, -lr]) for (const q of [1, -1]) { const o = add(new THREE.CylinderGeometry(Ra + .012, Ra + .012, .4, 26, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), M.black, false); o.position.set(q * (hw - .235), R, z); }
  const zf = zAt(1), zr = zAt(0), box = (w, h, d, x, y, z, m, rx = 0) => { const o = add(new THREE.BoxGeometry(w, h, d), m, false); o.position.set(x, y, z); o.rotation.x = rx; return o; };
  const race = car.body === 'race';
  if (!race) box(car.wid * .52, .15, .05, 0, .3, zf - .012, M.black);
  box(car.wid * .82, .025, .18, 0, floorY + .005, zf - .03, M.black); // ön dudak
  if (!race) for (const s of [1, -1]) box(.2, .1, .05, s * hw * .56, .3, zf - .02, M.black);
  const ty = keys(B.deck, .0) - .1;
  for (const s of [1, -1]) {
    if (car.body === 'super' || car.body === 'gt') for (const q of [.42, .68]) { const o = add(new THREE.CylinderGeometry(.062, .062, .04, 20).rotateX(Math.PI / 2), tail, false); o.position.set(s * hw * q, ty, zr - .005); }
    else box(hw * (race ? .5 : .36), race ? .04 : .11, .04, s * hw * .6, ty, zr - .006, tail);
    const ex = add(new THREE.CylinderGeometry(.045, .045, .14, 16, 1, true).rotateX(Math.PI / 2), M.chrome, false); ex.position.set(s * hw * (race ? .2 : .52), floorY + .13, zr);
    // Aynalar
    const mz = zAt(g3 - .045), my = keys(B.deck, g3) + .1; const mi = add(new THREE.SphereGeometry(.1, 12, 8), paint, false); mi.scale.set(.95, .6, .55); mi.position.set(s * hw * (race ? .9 : 1.02), my, mz);
    box(.16, .025, .04, s * hw * (race ? .78 : .92), my - .03, mz, M.black);
  }
  box(.5, .11, .02, 0, ty - .16, zr - .012, new THREE.MeshStandardMaterial({ color: 0xe9ebe6, roughness: .5 }));
  box(car.wid * .7, .15, .1, 0, floorY + .08, zr + .01, M.black);
  if (car.wing) {
    const wy = car.wing === 3 ? 1.02 : car.wing === 2 ? 1.28 : 1.4, wz = car.wing === 1 ? zAt(g0 + .035) : zr + .16;
    const o = box(car.wid * (car.wing === 1 ? .66 : .86), .028, car.wing === 1 ? .22 : .3, 0, wy, wz, car.wing === 3 ? M.black : paint, .1); o.castShadow = true;
    if (car.wing > 1) for (const s of [1, -1]) { box(.025, wy - ty - .02, .16, s * hw * .55, (wy + ty) / 2, wz + .02, M.black); box(.02, .16, .32, s * car.wid * .43, wy, wz, paint); }
  }
  if (race) { box(.03, .34, 1.25, 0, .86, zAt(.2), paint); for (const s of [1, -1]) box(car.wid * .16, .02, 1.3, s * hw * .9, floorY, zc, M.black); }
  if (car.body === 'muscle') for (const s of [1, -1]) box(.24, .012, 1.05, s * .26, keys(B.deck, .75) + .03, zAt(.75), M.black, .065);
  if (car.body === 'sedan') box(.55, .06, .4, 0, keys(B.deck, .8) + .035, zAt(.8), M.black, .1);

  // Tekerlekler
  const wg = wheelGeoms(R), wheels = [];
  for (let i = 0; i < 4; i++) {
    const steer = new THREE.Group(), spin = new THREE.Group(), s = i % 2 ? -1 : 1;
    steer.position.set(s * (hw - .125), R, i < 2 ? lf : -lr); steer.add(spin); if (s < 0) spin.scale.x = -1;
    for (const [g, m] of [[wg.tyre, M.tyre], [wg.rim, M.rim], [wg.disc, M.disc]]) { const o = new THREE.Mesh(g, m); o.castShadow = m === M.tyre; spin.add(o); }
    root.add(steer); wheels.push({ steer, spin, s });
  }
  // Zemin gölgesi (yumuşak temas)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(car.wid * 1.45, len * 1.22).rotateX(-Math.PI / 2), blobMat()); blob.position.set(0, .035, zc); blob.renderOrder = 2; root.add(blob);
  // Far parlamaları
  const glows = [];
  for (const [x, y, z, c, k] of [[hw * .72, keys(B.deck, .94) - .06, zf - .1, 0xfff0d0, 'h'], [-hw * .72, keys(B.deck, .94) - .06, zf - .1, 0xfff0d0, 'h'], [hw * .6, ty, zr - .08, 0xff2010, 't'], [-hw * .6, ty, zr - .08, 0xff2010, 't']]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sp.position.set(x, y, z); sp.scale.setScalar(.9); body.add(sp); glows.push({ sp, k });
  }
  if (ghost) root.traverse((o) => {
    if (o.isMesh) { o.castShadow = false; if (o === blob) o.visible = false; else { const f = (m) => { const c = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .16, depthWrite: false }); return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); } }
  });
  return {
    root, body, wheels, paint, setPaint, spec: car, spinA: [0, 0, 0, 0],
    setLights(night, brake) {
      lampMat.emissiveIntensity = night ? 2.6 : .25; tail.emissiveIntensity = brake ? 3.2 : night ? 1 : .2;
      for (const g of glows) g.sp.material.opacity = g.k === 'h' ? (night ? .75 : 0) : brake ? (night ? .8 : .35) : night ? .3 : 0;
    },
    dispose() { root.traverse((o) => { if (o.isMesh && !Object.values(wg).includes(o.geometry)) o.geometry.dispose(); }); },
  };
}

let _blob, _glow;
function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, s] of stops) g.addColorStop(o, s); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const blobMat = () => (_blob ||= new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(0,0,0,.85)'], [.55, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
export const glowTex = () => (_glow ||= radial([[0, 'rgba(255,255,255,1)'], [.15, 'rgba(255,255,255,.55)'], [.5, 'rgba(255,255,255,.1)'], [1, 'rgba(255,255,255,0)']]));

/** Fizik durumunu modele uygular. */
export function poseCar(m, p) {
  m.root.position.set(p.x, p.y, p.z);
  m.root.rotation.set(-Math.atan(p.slopeF || 0), p.h, 0, 'YXZ');
  m.body.rotation.set(p.pitch || 0, 0, p.roll || 0); m.body.position.y = p.bump || 0;
  for (let i = 0; i < 4; i++) { const w = m.wheels[i]; w.steer.rotation.y = i < 2 ? p.delta : 0; w.spin.rotation.x = p.wa ? p.wa[i] % 6.2831853 : 0; }
}
