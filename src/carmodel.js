// Araç modelleri: assets/cars altındaki GLB dosyalarını yükler, boya/cam/far malzemelerini kurar. Kaynaklar: assets/cars/LICENSES.md
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { FIT, buildDriver, plateMesh, rimWheel } from './cardetail.js';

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

// ---- Model yükleme ----
// assets/cars/*.glb: +z ileri, +x sol, y=0 zemin, orijin iki aksın ortası. "body" malzemeye göre birleşik, "wheel" sol tekerlek.
const loader = new GLTFLoader(), protos = {}, pending = {};
export function loadCar(id) {
  return (pending[id] ||= loader.loadAsync(new URL(`../assets/cars/${id}.glb`, import.meta.url).href).then((g) => {
    const get = (n) => { const o = [], r = g.scene.getObjectByName(n); r.traverse((m) => { if (m.isMesh) o.push(m); }); return o; };
    const p = { body: get('body'), wheel: get('wheel'), info: { ...g.scene.userData } };
    for (const m of [...p.body, ...p.wheel]) {
      const t = m.material, n = t.name.toLowerCase(); t.envMapIntensity = 1; crisp(t);
      for (const k of ['map', 'normalMap']) if (t[k]) t[k].anisotropy = 8;
      if (/rubber|tire|tier/.test(n)) { t.roughness = .86; t.metalness = 0; if (!t.map) t.color.set(0x0b0b0c); }
      if (/chrome|mirror/.test(n) && !t.map) { t.color.set(0xc9ced3); t.metalness = 1; t.roughness = .12; }
      if (/rim/.test(n) && !t.map) { t.metalness = .85; t.roughness = .28; if (t.color.r < .1) t.color.set(0x33373b); }
      if (/paint 2|plasticshiny/.test(n)) { t.metalness = .2; t.roughness = .16; t.color.set(0x0c0d0f); }
    }
    { const b = new THREE.Box3(); for (const m of p.wheel) { m.updateWorldMatrix(true, false); b.expandByObject(m, true); } p.info.wb = [b.min.x, b.max.x, b.max.y]; }
    p.info.box = {}; for (const k of ['head', 'tail']) { const m = p.body.find((o) => o.material.name === k); if (m) { m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m); p.info.box[k] = b; } }
    // Kaput kamerası: camın alt yarısından öne bakarken gövdenin üstünde kalan yükseklik
    const v = new THREE.Vector3(), pts = []; let nose = 0;
    for (const m of p.body) { if (!/^(paint|glass|trim)$|plastic|paint 2/i.test(m.material.name)) continue; m.updateWorldMatrix(true, false); const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); if (v.z > nose) nose = v.z; if (Math.abs(v.x) < .7 && v.z > 0) pts.push([v.z, v.y]); } }
    const ez = nose * .4; let ey = 0; for (const [z, y] of pts) if (z > ez - .12 && y > ey) ey = y; p.info.eye = [ey + .13, ez]; p.info.nose = nose;
    return (protos[id] = p);
  }).catch((e) => { delete pending[id]; throw e; }));
}
/** Hareket bulanıklığı maskesi: araç pikselleri alfa kanalına 0 yazar, böylece net kalır */
const crisp = (m) => { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.ZeroFactor; return m; };
export const carReady = (id) => !!protos[id];

const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1013, roughness: .03, metalness: 0, transparent: true, opacity: .58, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
const _dust = new THREE.Color(0x6d6252);
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .1, depthWrite: false });

/** Araç modelini kurar (önce loadCar beklenmeli). Yerel eksen: +z ileri, +x sol, orijin ağırlık merkezinin yerdeki izdüşümü. */
export function buildCar(car, color, { ghost = false, look = {} } = {}) {
  const P = protos[car.id]; if (!P) throw new Error('Model yüklenmedi: ' + car.id);
  const I = P.info, lf = car.L * (1 - car.fw), lr = car.L * car.fw, zc = (lf - lr) / 2, own = [];
  const paint = new THREE.MeshPhysicalMaterial({ metalness: .28, roughness: .36, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: 1 }); crisp(paint); own.push(paint);
  const setPaint = (c) => { paint.color.set(c); const h = {}; paint.color.getHSL(h); if (h.s > .3) paint.color.setHSL(h.h, Math.min(1, h.s * 1.2), h.l * .84); else paint.color.multiplyScalar(.82); const d = look.dirt || 0; if (d > .02) { paint.color.lerp(_dust, d * .38); paint.roughness = .36 + d * .4; paint.clearcoat = 1 - d * .75; paint.clearcoatRoughness = .025 + d * .4; } }; setPaint(color ?? car.color);
  const root = new THREE.Group(), body = new THREE.Group(), lamps = { head: [], tail: [] }; root.add(body);
  const inst = (src, mat) => { const o = new THREE.Mesh(src.geometry, mat); src.updateWorldMatrix(true, false); src.matrixWorld.decompose(o.position, o.quaternion, o.scale); return o; };
  for (const src of P.body) {
    const n = src.material.name; let m = src.material;
    if (ghost) m = ghostMat;
    else if (n === 'paint') { m = paint; for (const k of ['map', 'normalMap']) if (src.material[k]) paint[k] = src.material[k]; }
    else if (n === 'glass') m = glassMat;
    else if (lamps[n]) { m = crisp(src.material.clone()); m.emissive.set(n === 'head' ? 0xfff1d6 : 0xff0000); m.emissiveMap = n === 'head' ? null : m.map; m.roughness = .12; m.metalness = .1; if (!m.map) m.color.set(n === 'head' ? 0xcfd8de : 0x8a0a08); lamps[n].push(m); own.push(m); }
    const o = inst(src, m); o.position.z += zc; o.castShadow = !ghost && /^(paint|trim|glass)$|bottom|plastic|blockers/i.test(n); o.receiveShadow = false; if (n === 'glass') o.renderOrder = 3; body.add(o);
  }
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const steer = new THREE.Group(), spin = new THREE.Group(), hub = new THREE.Group(), s = i % 2 ? -1 : 1, R = i < 2 ? I.Rf : I.Rr;
    steer.position.set(s * (i < 2 ? I.xf : I.xr), R, i < 2 ? lf : -lr); steer.add(spin); spin.add(hub); if (s < 0) hub.rotation.y = Math.PI; hub.scale.setScalar(R / I.Rr);
    if (look.rim && !ghost) { const w = rimWheel(look.rim, look.rimC || 0, I.wb, mergeGeoms, mat4), ch = new THREE.Group(); hub.add(w.spin); if (s < 0) ch.rotation.y = Math.PI; ch.scale.setScalar(R / I.Rr); ch.add(w.caliper); steer.add(ch); }
    else for (const src of P.wheel) { const o = inst(src, ghost ? ghostMat : src.material); o.castShadow = !ghost && P.wheel.length < 3 || /tire|tier/i.test(src.material.name) && !ghost; hub.add(o); }
    root.add(steer); wheels.push({ steer, spin, s });
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(car.wid * 1.4, car.len * 1.18).rotateX(-Math.PI / 2), blobMat()); blob.position.set(0, .035, zc); blob.renderOrder = 2; blob.visible = !ghost; root.add(blob);
  const fit = FIT[car.id];
  if (!ghost && fit) {
    if (fit.seat) { const d = buildDriver(mergeGeoms, mat4, look.suit ?? 0xb3161f, look.helmet ?? 0xf2f2ee); d.position.set(fit.seat[0], fit.seat[1] - d.userData.top, fit.seat[2] + .17); body.add(d); }
    for (const [k, f] of [['front', 1], ['rear', -1]]) if (fit[k]) { const o = plateMesh(look.plate), [y, z, t] = fit[k]; o.position.set(0, y, z + f * .008); o.rotation.set(-t * f, f > 0 ? 0 : Math.PI, 0, 'YXZ'); body.add(o); }
  }
  const glows = [];
  if (!ghost) for (const [k, c] of [['head', 0xfff0d0], ['tail', 0xff2010]]) { const b = I.box[k]; if (!b) continue; for (const s of [1, -1]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); own.push(sp.material);
    sp.position.set(s * b.max.x * .82, (b.min.y + b.max.y) / 2, zc + (k === 'head' ? b.max.z + .08 : b.min.z - .06)); sp.scale.setScalar(.8); body.add(sp); glows.push({ sp, k: k[0] });
  } }
  if (!ghost) root.traverse((o) => { for (const m of o.isMesh ? [].concat(o.material) : []) if (!m.transparent) crisp(m); });
  return {
    root, body, wheels, paint, setPaint, spec: car, eye: { y: I.eye[0], z: I.eye[1] + zc, nose: I.nose + zc }, spinA: [0, 0, 0, 0],
    /** Canlı yansıma dokusu (null: sahnenin genel çevresi) */
    setEnv(t) { paint.envMap = t; if (!own.glass && t) { own.glass = glassMat.clone(); own.push(own.glass); body.traverse((o) => { if (o.material === glassMat) o.material = own.glass; }); } if (own.glass) own.glass.envMap = t; },
    setLights(night, brake) {
      for (const m of lamps.head) m.emissiveIntensity = night ? 2.2 : .03; for (const m of lamps.tail) m.emissiveIntensity = brake ? 1.5 : night ? .6 : .06;
      for (const g of glows) g.sp.material.opacity = g.k === 'h' ? (night ? .75 : 0) : brake ? (night ? .8 : .35) : night ? .3 : 0;
    },
    dispose() { for (const m of own) m.dispose(); blob.geometry.dispose(); },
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
