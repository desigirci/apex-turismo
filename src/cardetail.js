// Araç ayrıntıları: kasklı sürücü, plaka ve değiştirilebilir jantlar.
import * as THREE from 'three';

export const RIMS = ['Orijinal', 'Yıldız', 'Örgü', 'Derin', 'Türbin'];
export const RIM_COLORS = [['Gümüş', 0xc4c9ce], ['Antrasit', 0x3b3f45], ['Siyah', 0x101113], ['Bronz', 0x7a5230], ['Altın', 0xb08a3a], ['Beyaz', 0xe6e6e2]];
export const cleanPlate = (s) => String(s ?? '').toLocaleUpperCase('tr').replace(/[^A-Z0-9ÇĞİÖŞÜ ]/g, '').replace(/\s+/g, ' ').slice(0, 10);

// Yerel eksen buildCar ile aynı (+z ileri, +x sol). seat: [x, kaskın üstü, z]; front/rear: [y, z, eğim]
export const FIT = {
  marti: { seat: [.36, 1.31, -.02], front: [.36, 1.79, 0], rear: [.74, -2.05, 0] },
  poyraz: { seat: [.36, 1.21, -.27], front: [.4, 1.82, 0], rear: [.72, -2.4, 0] },
  kuzgun: { seat: [.36, 1.17, -.26], front: [.36, 2.25, 0], rear: [.775, -1.968, 0] },
  bora: { seat: [.37, 1.36, -.2], front: [.45, 1.94, 0], rear: [.85, -2.16, 0] },
  atmaca: { seat: [.38, 1.02, -.3], front: [.35, 2.15, 0], rear: [.5, -2.03, 0] },
  yildirim: { seat: [.4, 1.22, -.42], front: [.42, 2.12, 0], rear: [.78, -2.625, 0] },
  simsek: { seat: [.38, 1.14, .3], front: [.33, 2.45, 0], rear: [.5, -1.84, 0] },
  anka: {},
  karinca: { seat: [0.33, 1.44, -0.06], front: [0.39, 1.453, 0], rear: [0.43, -1.228, 0] },
  turna: { seat: [0.35, 1.33, -0.38], front: [0.25, 1.8, 0], rear: [0.51, -2.464, 0] },
  kervan: { seat: [0.38, 1.44, -0.31], front: [0.53, 1.95, 0], rear: [0.73, -2.279, 0] },
  yunus: { seat: [0.34, 0.99, 0.12], front: [0.33, 2.06, 0], rear: [0.55, -1.541, 0] },
  bulbul: { seat: [0.28, 1.25, -0.16], front: [0.31, 1.32, 0], rear: [0.57, -1.751, 0] },
  lodos: { seat: [0.33, 1.10, -0.30], front: [0.38, 1.86, 0], rear: [0.61, -2.159, 0] },
  kirlangic: { seat: [0.36, 1.16, -0.39], front: [0.39, 1.79, 0], rear: [0.53, -2.35, 0] },
  pasa: { seat: [0.40, 1.42, -0.25], front: [0.37, 2.38, 0], rear: [0.55, -2.86, 0] },
  hisar: { seat: [0.38, 1.03, -0.04], front: [0.41, 2.3, 0], rear: [0.73, -1.645, 0] },
  meltem: { seat: [0.36, 1.27, -0.27], front: [0.47, 1.985, 0], rear: [0.65, -2.315, 0] },
  katir: { seat: [0.35, 1.66, -0.34], front: [0.63, 2.02, 0], rear: [0.65, -2.685, 0] },
  findik: { seat: [0.35, 1.43, -0.46], front: [0.53, 1.8, 0], rear: [0.53, -2.244, 0] },
  imbat: { seat: [0.31, 1.21, -0.19] },
  keci: { seat: [0.37, 1.53, -0.16] },
  kasirga: { seat: [0.36, 0.98, -0.46] },
  alev: {},
};


let _visor; const SUIT = {};
/** Kalça orijinde oturan sürücü; kasık ve kollar direksiyona uzanır. */
export function buildDriver(merge, m4, suit, helmet) {
  const key = suit + ':' + helmet; const S = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
  const limb = (a, b, r1, r2, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r1, d.length(), 9); return { g, m: new THREE.Matrix4().compose(A.clone().addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), c }; };
  if (!SUIT[key]) {
    const L = [], H = [0, .66, -.17], glove = 0x15161a, trim = 0xf0f0ee;
    L.push({ g: S(.2), m: m4(0, .28, -.1, -.3, 0, 0, 1, 1.35, .62), c: suit }, { g: S(.17), m: m4(0, .45, -.14, -.3, 0, 0, 1.32, .55, .68), c: suit }, { g: S(.18), m: m4(0, .06, 0, 0, 0, 0, 1.05, .7, .95), c: suit });
    for (const s of [1, -1]) {
      L.push(limb([s * .21, .44, -.13], [s * .27, .25, .1], .062, .05, suit), limb([s * .27, .25, .1], [s * .15, .33, .36], .05, .038, suit), { g: S(.05, 8, 6), m: m4(s * .15, .34, .39, 0, 0, 0, .8, 1.1, 1), c: glove }, limb([s * .1, .04, .05], [s * .14, .17, .48], .085, .065, suit), limb([s * .14, .17, .48], [s * .12, -.12, .8], .06, .045, suit));
      L.push({ g: new THREE.BoxGeometry(.045, .36, .02), m: m4(s * .09, .33, .035, -.42, 0, 0), c: 0x1a1a1c });
    }
    L.push({ g: new THREE.CylinderGeometry(.06, .07, .1, 9), m: m4(0, .54, -.16), c: 0x1a1a1c }, { g: S(.142, 22, 16), m: m4(H[0], H[1], H[2], 0, 0, 0, .92, 1, 1.08), c: helmet }, { g: S(.105, 14, 10), m: m4(0, .59, -.085, 0, 0, 0, .95, .62, .9), c: helmet }, { g: new THREE.TorusGeometry(.139, .012, 6, 26), m: m4(0, .7, -.17, Math.PI / 2 + .1, 0, 0, .925, 1.08, 1), c: trim });
    L.push({ g: new THREE.TorusGeometry(.17, .014, 7, 24), m: m4(0, .33, .42, -.42), c: 0x111214 }, { g: new THREE.BoxGeometry(.3, .03, .015), m: m4(0, .33, .42, -.42), c: 0x111214 });
    SUIT[key] = merge(L);
    _visor ||= [new THREE.SphereGeometry(.1445, 20, 10, Math.PI * .1, Math.PI * .8, Math.PI * .36, Math.PI * .24).applyMatrix4(m4(0, .66, -.17, 0, 0, 0, .925, 1, 1.09)), new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: .08, metalness: .7, envMapIntensity: 1.3 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 })];
  }
  const g = new THREE.Group(); g.add(new THREE.Mesh(SUIT[key], _visor[2]), new THREE.Mesh(_visor[0], _visor[1])); g.userData.top = .802; return g;
}

const PL = {};
export function plateMesh(text) {
  const t = cleanPlate(text) || '34 APEX 01';
  if (!PL[t]) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 110; const x = c.getContext('2d'); x.fillStyle = '#eceeec'; x.fillRect(0, 0, 512, 110); x.fillStyle = '#0a3aa0'; x.fillRect(4, 4, 42, 102); x.fillStyle = '#fff'; x.font = '700 26px Arial'; x.textAlign = 'center'; x.fillText('TR', 25, 94);
    x.strokeStyle = '#16181b'; x.lineWidth = 6; x.strokeRect(3, 3, 506, 104); x.fillStyle = '#111316'; x.font = '700 88px "Arial Narrow",Arial'; x.textBaseline = 'middle'; x.fillText(t, 280, 60, 440);
    const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; const f = new THREE.MeshStandardMaterial({ map: m, roughness: .42, metalness: .1 }), e = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: .6 }); PL[t] = [e, e, e, e, f, e];
  }
  return new THREE.Mesh(PLG(), PL[t]);
}
let _plg; const PLG = () => (_plg ||= new THREE.BoxGeometry(.52, .112, .014));

// ---- Jantlar ----
const RM = {}, WG = {};
const rimMat = (c) => (RM[c] ||= new THREE.MeshStandardMaterial({ color: RIM_COLORS[c][1], metalness: c === 5 ? .1 : .82, roughness: c === 2 ? .32 : .24, side: THREE.DoubleSide }));
let tyreM, discM, sideM, calM;
/** Tekerlek ekseni x, dış yüz +x, merkez orijin. b: orijinal tekerleğin [xmin, xmax, yarıçap] ölçüsü */
export function rimWheel(type, color, [x0, x1, R], merge, m4) {
  const key = [type, x0.toFixed(3), x1.toFixed(3), R.toFixed(3)].join();
  if (!WG[key]) {
    const r = R * .715, W = x1 - x0, xc = (x0 + x1) / 2, ax = (g) => g.rotateZ(-Math.PI / 2), P = (l) => l.map(([a, b]) => new THREE.Vector2(a, b));
    // Lathe y ekseni -> +x
    const tyre = ax(new THREE.LatheGeometry(P([[r * .97, -W * .40], [r * 1.05, -W * .47], [R * .93, -W * .5], [R * .985, -W * .44], [R, -W * .3], [R, W * .3], [R * .985, W * .44], [R * .93, W * .5], [r * 1.05, W * .47], [r * .97, W * .40]]), 48)).translate(xc, 0, 0);
    const barrel = { g: ax(new THREE.LatheGeometry(P([[r * .99, W * .45], [r * 1.005, W * .43], [r * .95, W * .40], [r * .93, W * .3], [r * .9, -W * .1], [r * .97, -W * .44]]), 48)) };
    const L = [barrel], dish = type === 3 ? W * .02 : W * .24, face = W * .36, hub = r * .2;
    const spoke = (a, w0, w1, r0, r1, xh, xr, th) => { const s = new THREE.BoxGeometry(1, 1, 1, 1, 6, 1), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) + .5, y = r0 + (r1 - r0) * u, wd = w0 + (w1 - w0) * u; p.setXYZ(i, xh + (xr - xh) * u * u + p.getX(i) * th, y, p.getZ(i) * wd * (p.getX(i) > 0 ? .72 : 1)); } s.computeVertexNormals(); return { g: s, m: new THREE.Matrix4().makeRotationX(a) }; };
    const T2 = Math.PI * 2;
    if (type === 1) for (let k = 0; k < 5; k++) for (const d of [-.13, .13]) L.push(spoke(k / 5 * T2 + d, r * .17, r * .15, hub * .5, r * .97, dish, face, W * .13));
    if (type === 2) for (let k = 0; k < 10; k++) { for (const d of [-1, 1]) { const q = spoke(0, r * .06, r * .055, hub * .7, r * .98, dish, face, W * .09); q.g.applyMatrix4(new THREE.Matrix4().makeRotationX(d * .26)); q.m = new THREE.Matrix4().makeRotationX(k / 10 * T2 + d * .02); L.push(q); } }
    if (type === 3) for (let k = 0; k < 5; k++) L.push(spoke(k / 5 * T2, r * .34, r * .26, hub * .5, r * .93, dish, dish + W * .02, W * .14));
    if (type === 4) { for (let k = 0; k < 18; k++) L.push(spoke(k / 18 * T2, r * .12, r * .2, hub, r * .95, face * .92, face, W * .05)); L.push({ g: ax(new THREE.RingGeometry(r * .8, r * .96, 40).rotateX(-Math.PI / 2)).translate(face * .98, 0, 0) }); }
    L.push({ g: ax(new THREE.CylinderGeometry(hub, hub * 1.1, W * .12, 20)).translate(type === 4 ? face * .92 : dish + W * .04, 0, 0) }, { g: ax(new THREE.CylinderGeometry(hub * .45, hub * .5, W * .06, 16)).translate((type === 4 ? face * .92 : dish + W * .04) + W * .08, 0, 0) });
    const nuts = []; for (let k = 0; k < 5; k++) { const a = k / 5 * T2; nuts.push({ g: ax(new THREE.CylinderGeometry(.011, .011, .02, 6)).translate((type === 4 ? face * .92 : dish + W * .04) + W * .07, Math.cos(a) * hub * .7, Math.sin(a) * hub * .7), c: 0x222428 }); }
    const rim = merge([...L, ...nuts]).translate(xc, 0, 0);
    const disc = merge([{ g: ax(new THREE.CylinderGeometry(r * .78, r * .78, .024, 40)), c: 0x8b8f93 }, { g: ax(new THREE.CylinderGeometry(r * .4, r * .4, .05, 24)), c: 0x2a2c2f }]).translate(xc - W * .06, 0, 0);
    const side = ax(new THREE.RingGeometry(r * 1.06, R * .93, 64, 1).rotateX(-Math.PI / 2)).translate(xc + W * .492, 0, 0); { const p = side.attributes.position, u = side.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), q = Math.hypot(y, z); u.setXY(i, 1 - (Math.atan2(z, y) / T2 + .5), (q - r * 1.06) / (R * .93 - r * 1.06)); } const ix = side.index, u2 = side.attributes.uv; for (let i = 0; i < ix.count; i += 3) { const a = [0, 1, 2].map((k) => ix.getX(i + k)); if (Math.max(...a.map((k) => u2.getX(k))) - Math.min(...a.map((k) => u2.getX(k))) > .5) { ix.setX(i, 0); ix.setX(i + 1, 0); ix.setX(i + 2, 0); } } }
    const cal = new THREE.TorusGeometry(r * .74, W * .16, 6, 10, .95).rotateY(Math.PI / 2).rotateX(2.6).translate(xc - W * .06, 0, 0); WG[key] = { tyre, rim, disc, side, cal };
  }
  tyreM ||= new THREE.MeshStandardMaterial({ color: 0x141415, roughness: .88 }); discM ||= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .85, roughness: .35 }); calM ||= new THREE.MeshStandardMaterial({ color: 0xb5161f, roughness: .35 });
  if (!sideM) { const c = document.createElement('canvas'); c.width = 2048; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e9e9e4'; x.font = 'italic 900 46px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 4; i++) x.fillText(i % 2 ? 'SPORT R' : 'TOROS', 256 + i * 512, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; sideM = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }); }
  const G = WG[key], g = new THREE.Group(), add = (a, m, s) => { const o = new THREE.Mesh(a, m); o.castShadow = !!s; g.add(o); }; const rm = rimMat(color); add(G.tyre, tyreM, 1); add(G.rim, rm, 1); add(G.disc, discM); add(G.side, sideM); return { spin: g, caliper: new THREE.Mesh(G.cal, calM) };
}
