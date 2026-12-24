// Pist çevresi: gökyüzü, arazi, yol, bordür, bariyer, ağaç, bina, tribün.
import * as THREE from 'three';
import { clamp, lerp } from './physics.js';
import { mergeGeoms, mat4, glowTex } from './carmodel.js';
import { Rain } from './fx.js';
import { T as TEX, photoSky, detail, billboards, TREES, BUSH, Tufts, BAKE, extrude, tyreStack, grandstand, pitBuilding, flags } from './scenery.js';

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

export const THEMES = {
  coast: { photo: { tex: 'sky-b', az: Math.atan2(.4627, .6385), gain: 1.3 }, sun: [-.7247, .6157, .3094], sunCol: 0xffecd0, sunI: 3.7, hemi: [0xbcd4ee, 0x7d7a5c, .75], fog: lin(.44, .485, .52), fogD: .00042, env: .95, exp: 1.25 },
  alpine: { photo: { tex: 'sky-a', az: Math.atan2(.3775, .5543), gain: 1.25 }, sun: [.519, .7418, -.4246], sunCol: 0xfff4e4, sunI: 3.7, hemi: [0xc4dcf4, 0x5c6b4c, .7], fog: lin(.50, .55, .64), fogD: .0006, env: .95, exp: 1.2 },
  city: { top: 0x070d20, hor: 0x4a3a4c, gnd: 0x0a0c14, sun: [0.3, 0.75, 0.4], sunCol: 0xc9cfe6, sunI: 1.1, hemi: [0x8a8fa8, 0x6e5a48, 2.1], fog: 0x15151f, fogD: 0.0011, cloud: 0, night: true, env: 1.4, exp: 1.45 },
  studio: { top: 0xf4f6f8, hor: 0xffffff, gnd: 0xb9bec4, sun: [0.4, 0.8, 0.5], sunCol: 0xffffff, sunI: 2.2, hemi: [0xffffff, 0xaab0b6, .6], fog: 0xd9dde1, fogD: 0.02, cloud: 0, env: 1, exp: 1 },
};
const C = (h) => new THREE.Color(h);
/** Hava ve saate göre tema: day, dusk, rain, night */
export function themeFor(theme, cond = 'day') {
  const T = THEMES[theme], city = theme === 'city', s = T.sun;
  if (cond === 'rain') return city
    ? { ...T, hor: 0x54474c, top: 0x141824, fog: 0x1e1f29, fogD: .0032, wet: 1, rain: 1, grip: .78, bake: 0x9098a8, sunI: .5, exp: 1.5, sunDisc: 0, post: { sat: 1.02, warm: [.97, 1, 1.05] } }
    : { ...T, photo: null, top: 0x7d8993, hor: 0xb3bbc1, gnd: 0x59615f, cloudCol: [.62, .66, .7], cloud: .92, sunCol: 0xdfe6ec, sunI: .9, hemi: [0xd0dae2, 0x5a6058, 2.1], fog: lin(.40, .44, .47), fogD: .0024, wet: 1, rain: 1, grip: .78, bake: 0x9aa6a8, exp: 1.05, sunDisc: 0, post: { sat: .9, warm: [.96, 1, 1.04] } };
  if (cond === 'dusk' && !city) { const k = Math.hypot(s[0], s[2]); return { ...T, photo: null, top: 0x35548f, hor: 0xffb070, gnd: 0x5a4636, cloud: .52, cloudCol: [1, .78, .66], sun: [s[0] / k, .27, s[2] / k], sunCol: 0xffa055, sunI: 4.2, hemi: [0x9fb0e0, 0x7a5a42, .85], fog: lin(.60, .38, .25), fogD: T.fogD * 1.5, bake: 0xffc08c, exp: 1.12, flare: 1.5, post: { sat: 1.12, warm: [1.05, 1, .93] } }; }
  return { ...T, wet: city ? .42 : 0, bake: 0xffffff };
}

// ---- Gürültü ----
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= .5; } return s; };
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
function speckle(x, w, h, n, f, size = 1.5) { for (let i = 0; i < n; i++) { x.fillStyle = f(); const s = Math.random() * size + .5; x.fillRect(Math.random() * w, Math.random() * h, s, s); } }

export function makeSky(T) {
  if (T.photo) return photoSky({ ...T.photo, sun: T.sun, sunCol: T.sunCol, fog: T.fog });
  const sun = new THREE.Vector3(...T.sun).normalize();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C(T.top) }, hor: { value: C(T.hor) }, gnd: { value: C(T.gnd) }, sun: { value: sun }, sc: { value: C(T.sunCol) }, cl: { value: T.cloud }, night: { value: T.night ? 1 : 0 }, cc: { value: new THREE.Vector3(...(T.cloudCol || [1, 1, 1])) }, dk: { value: T.sunDisc ?? 1 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,gnd,sun,sc,cc; uniform float cl,night,dk;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.1+3.; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=v.y; vec3 c=mix(hor,top,pow(clamp(y,0.,1.),.5)); if(y<0.) c=mix(hor,gnd,clamp(-y*6.,0.,1.));
        float s=max(dot(v,sun),0.); c+=sc*(pow(s,8.)*.18+pow(s,90.)*.45)*(1.-night*.8)*dk; c+=sc*smoothstep(.9994,.9998,s)*(night>.5?1.2:14.)*dk;
        if(cl>0.&&y>0.02){ vec2 q=v.xz/(y+.12)*1.1; float k=fb(q+fb(q*.7)*.8); k=smoothstep(1.02-cl,1.25-cl*.8,k)*smoothstep(.02,.2,y); vec3 cw=mix(vec3(.72,.76,.82),vec3(1.05),smoothstep(.3,.8,fb(q*1.7+4.)))*cc+sc*pow(s,6.)*.35*dk; c=mix(c,cw,k*.85); }
        if(night*dk>.5&&y>0.){ vec2 q=floor(vec2(atan(v.x,v.z)*420.,y*520.)); c+=vec3(step(.9994,h(q)))*h(q+3.)*y*.6; }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = 9; return o;
}
export function envFromSky(renderer, T, extra) {
  const s = new THREE.Scene(), sky = makeSky(T); sky.scale.setScalar(50); s.add(sky); if (extra) extra(s);
  const p = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const rt = p.fromScene(s, 0.01, .1, 100); renderer.toneMapping = tm; p.dispose(); return rt.texture;
}

function ribbon(t, fa, fb, { ya = 0, yb = 0, tile = 12, color, mask, step = 1, u0 = 0, u1 = 1 } = {}) {
  const pos = [], uv = [], col = [], idx = [], n = t.n, m = Math.floor(n / step);
  const Y = (v, i) => (typeof v === 'function' ? v(i) : v);
  for (let q = 0; q <= m; q++) {
    const i = (q === m ? 0 : q * step), la = fa(i), lb = fb(i), s = (q === m ? n : q * step) * t.ds;
    pos.push(t.X[i] + t.TZ[i] * la, t.Y[i] + Y(ya, i), t.Z[i] - t.TX[i] * la, t.X[i] + t.TZ[i] * lb, t.Y[i] + Y(yb, i), t.Z[i] - t.TX[i] * lb);
    const L = t.length / Math.max(1, Math.round(t.length / tile)); uv.push(u0, s / L, u1, s / L);
    if (color) { const c = color(i); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    if (q < m && (!mask || mask(i))) { const a = q * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const BRANDS = [['MARMARA', '#c8102e', '#fff'], ['TOROS LASTİK', '#f5c400', '#111'], ['ÇAYKEYİF', '#0f6b3c', '#fff'], ['BOZKIR OIL', '#13294b', '#ffb81c'], ['EGE MOTOR', '#0077b6', '#fff'], ['SİMİTÇİ', '#e4572e', '#fff'], ['ANKA RACING', '#111', '#ff6a13'], ['POYRAZ', '#e9edf1', '#1f3c88']];
const brandTex = () => canvasTex(1024, 1024, (x, w) => BRANDS.forEach(([s, bg, fg], i) => {
  x.fillStyle = bg; x.fillRect(0, i * 128, w, 128); x.fillStyle = fg; x.font = 'italic 900 84px "Arial Narrow",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(s, w / 4, i * 128 + 66, 480); x.fillText(s, w * .75, i * 128 + 66, 480);
}));
/** Marka panosu: v aralığı seçilmiş düzlem */
function boardGeo(w, h, b) { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w > 8 ? 1 : .5), 1 - (b + 1 - uv.getY(i)) / 8); return g; }

export function buildEnvironment(track, renderer, quality, cond = 'day') {
  const theme = track.def.theme, T = themeFor(theme, cond), rgh = T.wet || 0, scene = new THREE.Scene(), city = theme === 'city', R = rng(track.def.id.replace('-r', '').length * 977 + track.n); BAKE.value.set(T.bake);
  const n = track.n, half = track.half, upd = [], ani = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  scene.fog = new THREE.FogExp2(T.fog, T.fogD);
  scene.environment = envFromSky(renderer, T);
  const sky = makeSky(T); scene.add(sky);
  scene.add(new THREE.HemisphereLight(...T.hemi));
  const sun = new THREE.DirectionalLight(T.sunCol, T.sunI), sd = new THREE.Vector3(...T.sun).normalize();
  sun.castShadow = quality > 0; sun.shadow.mapSize.setScalar(quality > 2 ? 3072 : quality > 1 ? 2048 : 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 10; sc.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);
  const std = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: .9, ...o }); m.envMapIntensity = o.envMapIntensity ?? T.env * .6; return m; };
  const mesh = (g, m, recv = true, cast = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = recv; o.castShadow = cast; scene.add(o); return o; };

  // ---- Yol ----
  const roadTex = canvasTex(1024, 2048, (x, w, h) => {
    x.fillStyle = city ? '#46484c' : '#5c5d60'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const v = Math.random() < .5 ? 0 : 255, a = Math.random() * w, b = Math.random() * h, r = 60 + Math.random() * 200; for (const o of [-h, 0, h]) { const g = x.createRadialGradient(a, b + o, 0, a, b + o, r); g.addColorStop(0, `rgba(${v},${v},${v},.05)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(a - r, b + o - r, r * 2, r * 2); } }
    for (let i = 0; i < 3; i++) { const b = Math.random() * h * .8, l = 100 + Math.random() * 260, q = Math.random() < .5 ? .04 : .52; x.fillStyle = `rgba(20,20,22,${.06 + Math.random() * .07})`; x.fillRect(q * w, b, .44 * w, l);  }
    for (const c of [.32, .68]) { const g = x.createLinearGradient((c - .2) * w, 0, (c + .2) * w, 0); g.addColorStop(0, 'rgba(18,18,20,0)'); g.addColorStop(.5, 'rgba(18,18,20,.30)'); g.addColorStop(1, 'rgba(18,18,20,0)'); x.fillStyle = g; x.fillRect((c - .2) * w, 0, .4 * w, h); }
    x.lineCap = 'round'; for (let i = 0; i < 16; i++) { x.strokeStyle = `rgba(12,12,13,${.12 + Math.random() * .2})`; x.lineWidth = 6 + Math.random() * 9; let a = (Math.random() < .5 ? .3 : .68) * w + (Math.random() - .5) * 160, b = Math.random() * h * .7; const l = 150 + Math.random() * 420, d = (Math.random() - .5) * 70; for (const o of [0, 118]) { x.beginPath(); x.moveTo(a + o, b); x.quadraticCurveTo(a + o + d * .2, b + l * .5, a + o + d, b + l); x.stroke(); } }
    x.strokeStyle = 'rgba(12,12,13,.5)'; x.lineWidth = 2.2; for (let i = 0; i < 7; i++) { x.beginPath(); let a = Math.random() * w, b = Math.random() * h * .8; x.moveTo(a, b); for (let k = 0; k < 12; k++) x.lineTo(a += (Math.random() - .5) * 50, b += Math.random() * 26); x.stroke(); }
    x.fillStyle = 'rgba(238,238,232,.93)'; x.fillRect(.022 * w, 0, .013 * w, h); x.fillRect(.965 * w, 0, .013 * w, h);
  }, { aniso: ani });
  mesh(ribbon(track, () => half, () => -half, { tile: 48 }), detail(std({ map: roadTex, roughness: city ? .86 : .84, envMapIntensity: city ? .9 : .5 }), { map: 'asphalt', size: 2.6, amt: .95, nrm: 'asphalt-n', nk: (city ? .35 : .5) * (1 - .6 * rgh), wet: rgh }));

  // ---- Bordürler ----
  const cr = C(0xc4161c), cw = C(0xe9e9e4), cb = C(0x1c5fa8), curve = new Float64Array(n);
  for (let i = 0; i < n; i++) { let k = 0; for (let j = -10; j <= 10; j++) { const q = track.K[(i + j + n) % n]; if (Math.abs(q) > Math.abs(k)) k = q; } curve[i] = k; }
  const kc = (i) => (Math.floor(i / 1.0) % 2 ? cw : theme === 'alpine' ? cr : city ? cr : cb), km = detail(std({ vertexColors: true, roughness: .65 }), { map: 'concrete', size: 1.6, amt: .85 });
  const kerb = (s) => {
    const g = ribbon(track, (i) => (s > 0 ? half + 1.1 : -half), (i) => (s > 0 ? half : -half - 1.1), { ya: s > 0 ? .06 : .012, yb: s > 0 ? .012 : .06, color: kc, mask: (i) => Math.abs(curve[i]) > 1 / 170 }).toNonIndexed();
    const c = g.attributes.color; for (let i = 0; i < c.count; i += 6) for (let j = 1; j < 6; j++) c.setXYZ(i + j, c.getX(i), c.getY(i), c.getZ(i));
    g.computeVertexNormals(); mesh(g, km);
  }; kerb(1); kerb(-1);

  // ---- Kenar şeritleri ----
  const vm = city ? detail(std({ color: 0x5d5f63, roughness: .85 }), { map: 'concrete', size: 3 }) : detail(new THREE.MeshLambertMaterial({ color: theme === 'alpine' ? 0x56733a : 0x737d3e }), { map: 'grass', size: 2.2, nrm: 'grass-n', nk: .55 });
  for (const s of [1, -1]) {
    const W = s > 0 ? track.WL : track.WR, e = (i) => s * half, o = (i) => s * (W[i] + .4);
    mesh(ribbon(track, s > 0 ? o : e, s > 0 ? e : o, { ya: s > 0 ? -.05 : 0, yb: s > 0 ? 0 : -.05, tile: 6, u1: 3 }), vm);
    const o2 = (i) => s * (W[i] + 13), hgt = city ? -.05 : -1.5;
    mesh(ribbon(track, s > 0 ? o2 : o, s > 0 ? o : o2, { ya: s > 0 ? hgt : -.05, yb: s > 0 ? -.05 : hgt, tile: 6, u1: 3 }), vm);
  }

  // ---- Bariyer ----
  const wallTex = canvasTex(1024, 128, (x, w, h) => {
    if (city) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b9babd'); g.addColorStop(1, '#77787c'); x.fillStyle = g; x.fillRect(0, 0, w, h); speckle(x, w, h, 5000, () => 'rgba(0,0,0,.12)', 3); x.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 4; i++) x.fillRect(i * 256, 0, 3, h); x.fillStyle = '#d6202a'; x.fillRect(0, 0, 512, 16); x.fillStyle = '#fff'; x.fillRect(512, 0, 512, 16); }
    else { for (let k = 0; k < 2; k++) { const g = x.createLinearGradient(0, k * 64, 0, k * 64 + 58); g.addColorStop(0, '#dfe3e6'); g.addColorStop(.3, '#8d9499'); g.addColorStop(.5, '#e6eaec'); g.addColorStop(.75, '#7f868b'); g.addColorStop(1, '#b9bfc3'); x.fillStyle = g; x.fillRect(0, k * 64, w, 58); x.fillStyle = 'rgba(20,20,20,.8)'; x.fillRect(0, k * 64 + 58, w, 6); } x.fillStyle = '#55595c'; for (let i = 0; i < 4; i++) x.fillRect(i * 256, 0, 12, h); }
  }, { aniso: ani });
  const vert = (lat, y0, y1, tile, mat, mask, cast) => { const g = ribbon(track, lat, lat, { ya: y0, yb: y1, tile, mask, u0: 0, u1: 1 }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); return mesh(g, mat, true, cast); };
  const h0 = city ? 1.05 : .85, wm = city ? detail(std({ map: wallTex, side: THREE.DoubleSide, roughness: .85 }), { map: 'concrete', size: 2.5, amt: .6 }) : null, tyreL = [], rail = std({ color: 0xb4babd, metalness: .75, roughness: .42, side: THREE.DoubleSide, envMapIntensity: .8 }), postL = [];
  const fence = canvasTex(128, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(150,155,160,.9)'; x.lineWidth = 1.6; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke(); } x.fillStyle = '#707478'; x.fillRect(0, 0, 5, h); });
  const fm = new THREE.MeshStandardMaterial({ map: fence, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .6 });
  for (const s of [1, -1]) {
    const W = s > 0 ? track.WL : track.WR, lat = (i) => s * (W[i] + .05);
    if (city) vert(lat, -.1, h0, 8, wm, null, true);
    else { // Çift sıra W profilli çelik korkuluk ve dikmeleri
      for (const y of [.3, .68]) mesh(extrude(track, lat, s, [[.05, y - .16], [0, y - .13], [0, y - .07], [.07, y - .02], [.07, y + .02], [0, y + .07], [0, y + .13], [.05, y + .16]]), rail, true, true);
      for (let i = 0; i < n; i += Math.max(1, Math.round(2 / track.ds))) { const l = lat(i) + s * .14; postL.push(mat4(track.X[i] + track.TZ[i] * l, track.Y[i] + .36, track.Z[i] - track.TX[i] * l, 0, Math.atan2(track.TX[i], track.TZ[i]))); }
    }
    if (city) vert((i) => s * (W[i] + .15), h0, h0 + 2.2, 3, fm);
    // Dış virajlarda lastik duvarı
    if (!city) {
      const step = Math.max(1, Math.round(.68 / track.ds)), sub = Math.max(1, Math.round(track.ds / .68)); for (let i = 0; i < n; i += step) { let c = 0; for (let j = 6; j < 34; j += 4) c = Math.max(c, -s * track.K[(i - j + n) % n]); if (c <= 1 / 95) continue; for (let q = 0; q < sub; q++) { const j = (i + 1) % n, f = q / sub, l = s * (lerp(W[i], W[j], f) - .36); tyreL.push([mat4(lerp(track.X[i], track.X[j], f) + track.TZ[i] * l, track.Y[i] - .04, lerp(track.Z[i], track.Z[j], f) - track.TX[i] * l), Math.floor((i * sub + q) / 5) % 2 ? 0xd8d8d4 : (Math.floor((i * sub + q) / 5) % 4 ? 0xb3202a : 0x2a2b2d)]); } }
    }
  }

  const inst = (g, m, list, cast = true) => { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = cast; o.receiveShadow = false; o.frustumCulled = false; scene.add(o); return o; };
  if (postL.length) inst(new THREE.BoxGeometry(.12, 1, .1), rail, postL).receiveShadow = true;
  if (tyreL.length) { const o = inst(tyreStack(), std({ roughness: .9, side: THREE.DoubleSide }), tyreL.map((q) => q[0]), false), c = new THREE.Color(); tyreL.forEach((q, i) => o.setColorAt(i, c.set(q[1]))); o.receiveShadow = true; }

  // ---- Arazi ----
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (let i = 0; i < n; i++) { minX = Math.min(minX, track.X[i]); maxX = Math.max(maxX, track.X[i]); minZ = Math.min(minZ, track.Z[i]); maxZ = Math.max(maxZ, track.Z[i]); }
  const near = (x, z) => { let b = 1e18, k = 0; for (let i = 0; i < n; i += 5) { const e = (x - track.X[i]) ** 2 + (z - track.Z[i]) ** 2; if (e < b) { b = e; k = i; } } return { d: Math.sqrt(b), i: k, w: Math.max(track.WL[k], track.WR[k]) }; };
  const natural = (x, z, y) => {
    if (city) return -.2;
    if (theme === 'coast') { const shore = clamp((x + 75 + fbm(z * .01, 3) * 50) / 60, 0, 1); const hill = Math.pow(Math.max(fbm(x * .0022 + 5, z * .0022) - .28, 0), 1.3) * 330 * clamp((x - 60) / 500 + clamp((z - 480) / 400, 0, 1) * .8, 0, 1.3); return lerp(-9, 3 + hill, shore); }
    const dc = Math.hypot(x - (minX + maxX) / 2, z - (minZ + maxZ) / 2); return y * .6 + Math.pow(fbm(x * .0032 + 9, z * .0032 + 2, 5), 1.6) * 210 * clamp((dc - 150) / 700, .12, 2.2);
  };
  const ground = (x, z) => { const q = near(x, z), y = track.Y[q.i], u = clamp((q.d - q.w - 13) / 110, 0, 1), e = u * u * (3 - 2 * u); return { y: city ? Math.min(...[y - .3]) : lerp(y - 1.7, natural(x, z, y), e), q }; };
  const mg = city ? 500 : 1100, seg = quality > 1 ? 190 : 130, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, sx = maxX - minX + mg * 2, sz = maxZ - minZ + mg * 2;
  const warp = (u) => { const a = u * 2 - 1; return (Math.sign(a) * Math.pow(Math.abs(a), 1.45) + 1) / 2; }; // merkezde sık ızgara
  const tg = new THREE.PlaneGeometry(1, 1, seg, seg).rotateX(-Math.PI / 2), tp = tg.attributes.position, tc = new Float32Array(tp.count * 3), wt = new Float32Array(tp.count * 3);
  const G1 = C(theme === 'coast' ? 0x7a7c42 : 0x4c662e), G2 = C(theme === 'coast' ? 0x566430 : 0x37502a), RK = C(theme === 'coast' ? 0xa08c70 : 0x857f76), SN = C(0xf2f6fa), SA = C(0xd9c79c), cc = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = cx + (warp(tp.getX(i) + .5) - .5) * sx, z = cz + (warp(tp.getZ(i) + .5) - .5) * sz, g = ground(x, z); tp.setXYZ(i, x, g.y, z);
    cc.copy(G1).lerp(G2, fbm(x * .02, z * .02));
    const sl = Math.hypot(ground(x + 6, z).y - g.y, ground(x, z + 6).y - g.y) / 6; let rk = clamp((sl - .42 + (fbm(x * .05, z * .05) - .5) * .3) / .2, 0, 1), sa = 0, sn = 0;
    if (theme === 'alpine') { rk = Math.max(rk, clamp((g.y - 85 + fbm(x * .03, z * .03) * 40) / 40, 0, 1)); sn = clamp((g.y - 125 + fbm(x * .02, z * .02) * 50) / 30, 0, 1) * clamp((1.15 - sl) / .3, 0, 1); }
    if (theme === 'coast') sa = clamp((2.2 - g.y) / 2.5, 0, 1); if (city) rk = sa = sn = 0; cc.lerp(RK, rk).lerp(SA, sa).lerp(SN, sn); wt.set([rk, sa, sn], i * 3);
    if (city) cc.set(0x33353a); tc.set([cc.r, cc.g, cc.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setAttribute('wt', new THREE.BufferAttribute(wt, 3)); tg.computeVertexNormals();
  const land = mesh(tg, city ? detail(std({ vertexColors: true, roughness: .9 }), { map: 'concrete', size: 5 }) : detail(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff }), { map: 'grass', size: 3.4, nrm: 'grass-n', nk: .6, splat: true })); land.renderOrder = 5; // yolun altında kalan pikseller boyanmasın

  if (theme === 'coast') {
    const nt = canvasTex(256, 256, (x, w, h) => { const im = x.createImageData(w, h), H = (a, b) => { const p = Math.PI * 2 / 256; let s = 0; for (const [kx, ky, q] of [[2, 3, 1], [5, -3, .7], [-7, 8, .5], [13, 5, .35], [-11, 17, .25], [23, -9, .2]]) s += Math.sin(a * p * kx + b * p * ky + kx) * q; return s; }; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = H(i + 1, j) - H(i - 1, j), dy = H(i, j + 1) - H(i, j - 1); im.data.set([128 - dx * 150, 128 - dy * 150, 255, 255], (j * w + i) * 4); } x.putImageData(im, 0, 0); }, { srgb: false }); nt.repeat.set(130, 130);
    const sea = mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x14506a, roughness: .16, metalness: .25, normalMap: nt, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 1 }), false); sea.position.set(cx, -.6, cz);
    upd.push((t) => { nt.offset.set(t * .012, t * .02); });
  }

  // ---- Ağaçlar ----
  const place = (count, min, max, fn) => { const out = []; let g = 0; while (out.length < count && g++ < count * 12) { const i = Math.floor(R() * n), s = R() < .5 ? 1 : -1, W = s > 0 ? track.WL[i] : track.WR[i], l = s * (W + min + R() ** 1.7 * (max - min)), x = track.X[i] + track.TZ[i] * l, z = track.Z[i] - track.TX[i] * l, q = near(x, z); if (q.d < q.w + min - 1) continue; if (q.d < q.w + 24 && Math.min(q.i, n - q.i) * track.ds < 135) continue; const p = fn(x, z, q); if (p) out.push(p); } return out; };
  if (!city) {
    const L = TREES[theme].map(() => []), al = theme === 'alpine', hi = quality > 1;
    place(hi ? (al ? 5200 : 1700) : (al ? 2000 : 700), 5, al ? 420 : 360, (x, z) => { const y = ground(x, z).y; if (y < 1.4 || y > 120) return null; const k = Math.floor(R() * L.length), s = TREES[theme][k][2] * (.8 + R() * .75); L[k].push([x, y - .12, z, s, .82 + R() * .3, .92 + R() * .2]); return 1; });
    TREES[theme].forEach(([nm, meta], k) => scene.add(billboards(nm, L[k], meta, T.sun))); const vy = (x, z, q) => (q.d < q.w + 13 ? lerp(track.Y[q.i] - .05, track.Y[q.i] - 1.5, clamp((q.d - q.w) / 13, 0, 1)) : ground(x, z).y);
    const bush = []; place(hi ? 1000 : 350, 1.6, 60, (x, z, q) => { const y = vy(x, z, q); if (y < .5) return null; bush.push([x, y - .06, z, .22 + R() * .42, .85 + R() * .3, 1 + R() * .3]); return 1; }); scene.add(billboards(BUSH[theme][0], bush, BUSH[theme][1], T.sun));
    // Çim öbekleri: pist boyunca 12 m'lik dilimler
    if (quality > 0) { const per = Math.max(1, Math.round(12 / track.ds)), nc = Math.floor(n / per), num = hi ? 620 : 220; let bi = 0; const tf = new Tufts(scene, theme, T.sun, (k) => Array.from({ length: num }, () => { const i = Math.min(n - 1, Math.floor((k + R()) * per)), s = R() < .5 ? 1 : -1, W = s > 0 ? track.WL[i] : track.WR[i], q = R() ** 1.5, l = s * (half + 1.3 + q * (W + 9 - half)), a = Math.abs(l), y = a < W ? lerp(0, -.05, (a - half) / (W - half)) : lerp(-.05, -1.5, (a - W - .4) / 12.6); return [track.X[i] + track.TZ[i] * l, track.Y[i] + y, track.Z[i] - track.TX[i] * l, (a > W - .8 ? 1.2 : .5) * (.6 + R() * .9), .8 + R() * .4, .9 + R() * .5]; }), nc, hi ? 6 : 4);
      upd.push((t, f) => { let b = 1e18; for (let i = 0; i < n; i += per) { const e = (f.x - track.X[i]) ** 2 + (f.z - track.Z[i]) ** 2; if (e < b) { b = e; bi = i; } } tf.update(Math.min(nc - 1, Math.floor(bi / per)), t); }); }
    scene.traverse((o) => { if (o.userData.time && o.isMesh && !o.userData.tuft) { const u = o.userData.time; upd.push((t) => { u.value = t; }); } });
  }

  // ---- Şehir ----
  if (city) {
    // Fotoğraf cepheler: [doku, ışık dokusu, karo genişliği (m), karo yüksekliği (m), ışık]
    const f1e = canvasTex(512, 512, (x, w) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, w); const k = w / 537; for (let i = -1; i < 6; i++) for (let j = 0; j < 6; j++) if (Math.random() < .4) { x.fillStyle = ['#ffd9a0', '#ffc47a', '#ffe9c8', '#cfe0ff'][Math.floor(Math.random() * 4)]; x.globalAlpha = .3 + Math.random() * .6; x.fillRect((62 + i * 89.5) * k, (61 + j * 89.5) * k, 26 * k, 56 * k); x.fillRect((93 + i * 89.5) * k, (61 + j * 89.5) * k, 26 * k, 56 * k); } x.globalAlpha = 1; });
    const FC = [['f1', f1e, 20, 20, 1.1], ['f2', TEX('f2e'), 36, 38, 1.5], ['f3', TEX('f3e'), 30, 30, 2.2], ['f4', TEX('f4e'), 26, 26, 2.4]], SETS = FC.map(() => ({ pos: [], uv: [], nor: [] })), shops = { pos: [], uv: [], nor: [] }, roofs = [];
    const add = (T, g) => { T.pos.push(...g.attributes.position.array); T.uv.push(...g.attributes.uv.array); T.nor.push(...g.attributes.normal.array); }, taken = [];
    place(quality > 1 ? 420 : 240, 13, 330, (x, z, q) => {
      const w = 14 + R() * 16, d = 14 + R() * 16; if (q.d < q.w + 5 + Math.max(w, d) * .75) return null; if (taken.some((b) => Math.hypot(b[0] - x, b[1] - z) < (b[2] + Math.max(w, d)) * .62)) return null; taken.push([x, z, Math.max(w, d)]);
      const far = clamp((q.d - 40) / 200, 0, 1), h = 10 + R() * 26 + far * R() * 80, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), a = Math.atan2(track.TX[q.i], track.TZ[q.i]); g.applyMatrix4(mat4(x, h / 2 - 1, z, 0, a));
      const k = h > 48 ? 1 + Math.floor(R() * 3) : Math.floor(R() * 2.4) % 2, [, , tw, th] = FC[k], U = g.attributes.uv, N = g.attributes.normal, ou = Math.floor(R() * 6) / 6, ov = Math.floor(R() * 6) / 6, side = (i) => Math.abs(new THREE.Vector3(N.getX(i), 0, N.getZ(i)).dot(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)))) > .5 ? d : w;
      for (let i = 0; i < U.count; i++) if (N.getY(i) > .5) U.setXY(i, .001, .001); else U.setXY(i, ou + U.getX(i) * Math.max(1, Math.round(side(i) / tw * 6)) / 6, ov + U.getY(i) * Math.round(h / th * 6) / 6);
      add(SETS[k], g); if (q.d < q.w + 75) { const sg = new THREE.BoxGeometry(w + .5, 4.4, d + .5).toNonIndexed(), u = sg.attributes.uv, o = Math.floor(R() * 8) / 8; for (let i = 0; i < u.count; i++) u.setXY(i, Math.abs(sg.attributes.normal.getY(i)) > .5 ? .001 : o + u.getX(i) * Math.round(w / 6) / 8, Math.abs(sg.attributes.normal.getY(i)) > .5 ? .999 : u.getY(i)); sg.applyMatrix4(mat4(x, 1.9, z, 0, a)); add(shops, sg); }
      roofs.push({ g: new THREE.BoxGeometry(w + .4, .9, d + .4), m: mat4(x, h - .7, z, 0, a), c: 0x3a3c42 }); for (let i = 0; i < 3; i++) { const u = (R() - .5) * w * .6, v = (R() - .5) * d * .6; roofs.push({ g: new THREE.BoxGeometry(2 + R() * 3, 1.5 + R() * 2.5, 2 + R() * 3), m: mat4(x + Math.cos(a) * u + Math.sin(a) * v, h + .5, z - Math.sin(a) * u + Math.cos(a) * v, 0, a), c: 0x4a4c52 }); }
      return [x, z];
    });
    const geo = (T) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2)); return g; };
    FC.forEach(([nm, em, , , k], i) => SETS[i].pos.length && mesh(geo(SETS[i]), std({ map: TEX(nm), emissiveMap: em, emissive: 0xffffff, emissiveIntensity: k, roughness: i > 1 ? .22 : .75, metalness: i > 1 ? .4 : 0, envMapIntensity: 1 }), false));
    const NAMES = [['Köşe Kahve', '#5a2d14', '#ffe2b0'], ['ECZANE', '#c8102e', '#fff'], ['Balık Evi', '#0b4f7a', '#fff'], ['Kitabevi', '#1d4a36', '#ffe9b8'], ['Tatlıcı', '#8a1f4a', '#ffe0ec'], ['Manav', '#2d6b1f', '#fff'], ['Terzi', '#23272e', '#ffd77a'], ['Çorbacı', '#d8791c', '#fff']];
    const shop = canvasTex(2048, 256, (x, w, h) => NAMES.forEach(([t, bg, fg], i) => { const X = i * 256, warm = ['#ffe0ac', '#fff3dc', '#dcecff', '#ffd08a'][i % 4]; x.fillStyle = '#1c1d21'; x.fillRect(X, 0, 256, h); x.fillStyle = bg; x.fillRect(X + 8, 14, 240, 58); x.fillStyle = fg; x.font = '700 40px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X + 128, 45, 220);
      const g = x.createLinearGradient(0, 84, 0, h); g.addColorStop(0, warm); g.addColorStop(1, '#6b5638'); x.fillStyle = g; x.fillRect(X + 14, 84, 152, 150); x.fillRect(X + 178, 84, 62, 166); for (let q = 0; q < 26; q++) { x.fillStyle = `hsla(${Math.random() * 360},45%,${15 + Math.random() * 35}%,.75)`; const r = Math.floor(Math.random() * 3); x.fillRect(X + 18 + Math.random() * 138, 122 + r * 40 - Math.random() * 18, 6 + Math.random() * 12, 18 + Math.random() * 8); } x.fillStyle = 'rgba(30,24,18,.7)'; for (let q = 0; q < 3; q++) x.fillRect(X + 14, 138 + q * 40, 152, 4); x.strokeStyle = '#16171a'; x.lineWidth = 5; x.strokeRect(X + 14, 84, 152, 150); x.strokeRect(X + 178, 84, 62, 166); x.beginPath(); x.moveTo(X + 90, 84); x.lineTo(X + 90, 234); x.stroke(); }));
    if (shops.pos.length) mesh(geo(shops), std({ map: shop, emissiveMap: shop, emissive: 0xffffff, emissiveIntensity: .75, roughness: .5 }), false);
    mesh(mergeGeoms(roofs), std({ vertexColors: true, roughness: .9 }), false);
    // Sokak lambaları + yolda ışık havuzları
    const poles = [], heads = [], glows = [], sp = Math.round(26 / track.ds);
    for (let i = 0, k = 0; i < n - sp / 2; i += sp, k++) {
      const s = k % 2 ? 1 : -1, l = s * ((s > 0 ? track.WL[i] : track.WR[i]) + .7), x = track.X[i] + track.TZ[i] * l, z = track.Z[i] - track.TX[i] * l, y = track.Y[i], a = Math.atan2(track.TX[i], track.TZ[i]);
      poles.push(mat4(x, y, z, 0, a + (s > 0 ? 0 : Math.PI), 0)); const hx = track.X[i] + track.TZ[i] * (l - s * 3), hz = track.Z[i] - track.TX[i] * (l - s * 3);
      heads.push(mat4(hx, y + 8.38, hz, 0, a)); glows.push(hx, y + 8.2, hz);
    }
    inst(mergeGeoms([{ g: new THREE.CylinderGeometry(.07, .12, 8.5, 7), m: mat4(0, 4.2, 0) }, { g: new THREE.CylinderGeometry(.05, .05, 3.2, 6), m: mat4(-1.5, 8.45, 0, 0, 0, Math.PI / 2) }]), std({ color: 0x4a4e55, metalness: .6, roughness: .5 }), poles, false);
    inst(new THREE.BoxGeometry(.9, .1, .35), new THREE.MeshBasicMaterial({ color: C(0xffd9a6).multiplyScalar(2.5) }), heads, false);
    // Lamba ışığı: yolu izleyen, enine ve boyuna yumuşayan şerit
    const poolTex = canvasTex(128, 4, (x) => { const g = x.createLinearGradient(0, 0, 128, 0); for (let i = 0; i <= 10; i++) { const v = Math.round(255 * Math.pow(Math.sin(Math.PI * i / 10), .7)); g.addColorStop(i / 10, `rgb(${v},${v},${v})`); } x.fillStyle = g; x.fillRect(0, 0, 128, 4); }), lc = new THREE.Color(0xffb468), cc = new THREE.Color();
    mesh(ribbon(track, (i) => track.WL[i], (i) => -track.WR[i], { ya: .04, yb: .04, color: (i) => cc.copy(lc).multiplyScalar(.45 + .55 * Math.cos(Math.PI * (i % sp) / sp) ** 2) }), new THREE.MeshBasicMaterial({ map: poolTex, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: quality > 0 ? (T.rain ? .035 : .06) : .2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false).renderOrder = 1;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3)); scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex(), size: 5, color: 0xffcf96, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .8 })));
  }

  // ---- Start alanı, tribün, panolar ----
  const bt = brandTex(); bt.anisotropy = ani; const bm = city ? new THREE.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: .8, side: THREE.DoubleSide }) : std({ map: bt, side: THREE.DoubleSide, roughness: .6 });
  const frame = (i, lat, y = 0) => { i = ((i % n) + n) % n; const a = Math.atan2(track.TX[i], track.TZ[i]); return { x: track.X[i] + track.TZ[i] * lat, y: track.Y[i] + y, z: track.Z[i] - track.TX[i] * lat, a }; };
  const put = (o, f, ry = 0) => { o.position.set(f.x, f.y, f.z); o.rotation.y = f.a + ry; scene.add(o); return o; };
  const checker = canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f2f2f2'; x.fillRect(i * 16, j * 16, 16, 16); } });
  const decal = (w, d, f, mat) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); o.receiveShadow = true; o.renderOrder = 1; f.y += .02; return put(o, f); };
  const dm = (o) => std({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });
  decal(half * 2, 1.4, frame(0, 0), dm({ map: checker }));
  const lm = dm({ color: 0xeeeeea }); for (let k = 0; k < 8; k++) { const s = -Math.round((10 + k * 9) / track.ds), l = k % 2 ? 2.7 : -2.7; decal(2.6, .14, frame(s, l), lm); }
  const steel = std({ color: 0x7d848a, metalness: .5, roughness: .45 });
  const gw = Math.max(track.WL[0], track.WR[0]) * 2 + 1, gan = new THREE.Group();
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 7.4, .5), steel); p.position.set(s * gw / 2, 3.7, 0); p.castShadow = true; gan.add(p); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(gw + .5, 1.7, .5), steel); top.position.y = 7; top.castShadow = true; gan.add(top);
  const title = canvasTex(1024, 96, (x, w, h) => { x.fillStyle = '#d8232a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = 'italic 900 70px "Arial Narrow",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('APEX TURISMO', w / 2, h / 2 + 4); for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) { x.fillRect(i * 16, j * 16, 16, 16); x.fillRect(w - 16 - i * 16, j * 16, 16, 16); } }, { repeat: false });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(gw - 2, 1.4), city ? new THREE.MeshBasicMaterial({ map: title }) : std({ map: title })); p.position.set(0, 7, s * .27); if (s < 0) p.rotation.y = Math.PI; gan.add(p); }
  const lamps = []; for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0x220404 })); o.position.set((i - 2) * .62, 5.75, -.32); gan.add(o); lamps.push(o); const b = new THREE.Mesh(new THREE.BoxGeometry(.56, .56, .2), std({ color: 0x101112 })); b.position.set((i - 2) * .62, 5.75, -.15); gan.add(b); }
  put(gan, frame(2, 0));
  // Tribün
  const env = { night: city, std, merge: mergeGeoms, m4: mat4, R, steel };
  const ok = (f, d, L) => [-L / 2, 0, L / 2].every((k) => [d * .3, d].every((e) => { const c = Math.cos(f.a), s = Math.sin(f.a), x = f.x + c * e * f.s + s * k, z = f.z - s * e * f.s + c * k, q = near(x, z); return q.d > q.w + 1; }));
  const site = (off, s, gap, dy = -.35) => { const i = ((Math.round(off / track.ds) % n) + n) % n, W = s > 0 ? track.WL[i] : track.WR[i], f = frame(i, s * (W + gap), dy); f.s = s; return f; };
  let left = 0; for (const off of [-78, -28, 26, 76]) { const f = site(off, 1, 3); if (ok(f, 9, 46)) { put(grandstand({ ...env, L: 46, rows: quality > 1 ? 9 : 7, roof: left++ % 2 ? 0xe4e6e8 : 0xb7222b }), f); } }
  const logo = (k) => { const t = bt.clone(); t.repeat.set(.5, 1 / 8); t.offset.set(0, 1 - (k % 8 + 1) / 8); t.needsUpdate = true; return t; };
  for (const [off, L] of [[-8, 72], [-20, 48], [-44, 48]]) { const f = site(off, -1, 4.2); if (ok(f, 11, L)) { put(pitBuilding({ ...env, L, sign: logo }), f, Math.PI); break; } }
  const FL = []; for (let k = 0; k < 14; k++) { const s = k % 2 ? 1 : -1, f = site(-96 + k * 15, s, s > 0 ? 1.9 : 2.4, -.2); FL.push([f.x, f.y, f.z, f.a + .5, [0xc8202c, 0xf2f2ee, 0x1f4f9a, 0xf0b81c][k % 4]]); }
  const fl = flags(FL, mat4, mergeGeoms, steel); scene.add(fl); upd.push((t) => { fl.userData.time.value = t; });
  // Tribün önü tel örgü
  if (!city) for (const s of [1, -1]) { const W = s > 0 ? track.WL : track.WR, rn = Math.round(108 / track.ds); vert((i) => s * (W[i] + .5), .8, 3.6, 3, fm, (i) => i < rn || i > n - rn); }

  // Reklam panoları ve viraj okları
  const chev = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#d8232a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { const o = i * 128 + 14; x.beginPath(); x.moveTo(o, 10); x.lineTo(o + 40, 10); x.lineTo(o + 95, 64); x.lineTo(o + 40, 118); x.lineTo(o, 118); x.lineTo(o + 55, 64); x.fill(); } });
  let last = -99, lastB = -99;
  for (let i = 0; i < n; i++) {
    const k = track.K[i];
    if (i - lastB > 48 && Math.abs(k) < 1 / 300) { lastB = i; const s = R() < .5 ? 1 : -1, W = s > 0 ? track.WL[i] : track.WR[i], o = new THREE.Mesh(boardGeo(9, 1.35, Math.floor(R() * 8)), bm); if (city) { o.position.set(0, 0, 0); put(o, frame(i, s * (W - .02), .56), s > 0 ? -Math.PI / 2 : Math.PI / 2); o.scale.y = .62; } else put(o, frame(i, s * (W + 1.2), 1.1), s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    if (i - last > 50 && Math.abs(k) > 1 / 90) {
      last = i; const s = -Math.sign(k);
      for (let q = 6; q < 26; q += 6) { const j = (i + q) % n, W = s > 0 ? track.WL[j] : track.WR[j], m = std({ map: chev.clone(), side: THREE.DoubleSide, emissive: city ? 0x661111 : 0 }); if (s < 0) m.map.repeat.x = -1; const o = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), m); put(o, frame(j, s * (W + .5), city ? 1.9 : 1.6), s > 0 ? -Math.PI / 2 - .5 : Math.PI / 2 + .5); }
      for (const [d, a] of [[50, 1], [100, 2], [150, 3]]) { const j = (i - Math.round(d / track.ds) + n) % n; if (Math.abs(track.K[j]) > 1 / 150) continue; const t = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = '900 66px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(a * 50, 64, 68); }, { repeat: false }); const o = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), std({ map: t, emissive: city ? 0x444444 : 0 })); put(o, frame(j, s * ((s > 0 ? track.WL[j] : track.WR[j]) - .4), 1.5), Math.PI); }
    }
  }
  if (T.rain) { const rn = new Rain(scene, quality > 1 ? 2600 : 900, city ? .5 : .34); upd.push((t, f, cam, vel) => rn.update(t, cam, vel)); }
  // Araç yansımasında görünecek büyük parçalar (çim, çalı ve seyirci hariç)
  if (quality > 2) scene.traverse((o) => { if (o.isLight) o.layers.enable(1); else if ((o.isMesh && (!o.isInstancedMesh || o.count < 900) && !(o.userData.fill && !o.castShadow)) || o.isPoints) o.layers.enable(1); });
  return {
    scene, theme: T, night: !!T.night, wet: !!T.rain, sd, sun, lamps,
    setLamps(k, green) { lamps.forEach((l, i) => l.material.color.set(green ? 0x18ff50 : i < k ? 0xff1a10 : 0x220404)); },
    update(t, f, cam, vel) { for (const u of upd) u(t, f, cam, vel); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(sd, 200); },
    dispose() { scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? [].concat(o.material) : []; for (const m of ms) { if (!m.map?.userData.keep) m.map?.dispose(); m.dispose(); } }); scene.environment?.dispose(); },
  };
}

/** Garaj/galeri için stüdyo sahnesi. */
export function buildStudio(renderer) {
  const T = THEMES.studio, s = new THREE.Scene(); s.background = C(0xd5dade); s.fog = new THREE.Fog(0xd5dade, 14, 34);
  s.environment = envFromSky(renderer, { ...T, top: 0x4a5158, hor: 0x8b949c, gnd: 0x3c4146 }, (q) => {
    const e = (w, h, x, y, z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(0xffffff).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); q.add(m); };
    e(16, 2.4, 0, 12, 4, 9); e(16, 1.4, 0, 11, -5, 7); e(14, 1.6, 13, 6, 0, 6); e(14, 1.6, -13, 6, 0, 5); e(3, 7, 9, 4, 11, 3); e(3, 7, -9, 4, 11, 2.5); const d = new THREE.Mesh(new THREE.BoxGeometry(40, 2.2, .1), new THREE.MeshBasicMaterial({ color: 0x23282d })); d.position.set(0, .6, -20); q.add(d);
  });
  const k = new THREE.DirectionalLight(0xffffff, 1.3); k.position.set(4, 9, 5); k.castShadow = true; k.shadow.mapSize.setScalar(2048); k.shadow.radius = 6; const c = k.shadow.camera; c.left = c.bottom = -6; c.right = c.top = 6; k.shadow.bias = -.0004; k.shadow.normalBias = .03; s.add(k, new THREE.HemisphereLight(0xffffff, 0x9aa2aa, .5));
  const tex = canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = '#c6ccd1'; x.fillRect(0, 0, w, h); speckle(x, w, h, 30000, () => `rgba(${Math.random() < .5 ? '255,255,255' : '60,70,80'},.05)`, 3); });
  const f = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: .42, metalness: .05, envMapIntensity: .6 })); f.receiveShadow = true; s.add(f);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.35, 3.4, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8232a })); ring.position.y = .012; s.add(ring);
  const turn = new THREE.Group(); s.add(turn); return { scene: s, turn };
}
