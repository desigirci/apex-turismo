// Pist çevresi: gökyüzü, arazi, yol, bordür, bariyer, ağaç, bina, tribün.
import * as THREE from 'three';
import { clamp, lerp } from './physics.js';
import { mergeGeoms, mat4, glowTex } from './carmodel.js';

export const THEMES = {
  coast: { top: 0x2a78d0, hor: 0xffe6c4, gnd: 0x9fb3b8, sun: [-0.82, 0.34, 0.35], sunCol: 0xffe2b8, sunI: 3.6, hemi: [0xbcd4ee, 0x7d7a5c, 0.75], fog: 0xdcd6c6, fogD: 0.0005, cloud: .47, env: .95, exp: 1.35 },
  alpine: { top: 0x1f5fae, hor: 0xcfe2f0, gnd: 0x8aa0a8, sun: [0.55, 0.62, -0.45], sunCol: 0xfff4e0, sunI: 3.5, hemi: [0xc4dcf4, 0x5c6b4c, 0.8], fog: 0xc6d8e6, fogD: 0.0007, cloud: .45, env: .95, exp: 1.25 },
  city: { top: 0x070d20, hor: 0x4a3a4c, gnd: 0x0a0c14, sun: [0.3, 0.75, 0.4], sunCol: 0xc9cfe6, sunI: 1.1, hemi: [0x8a8fa8, 0x6e5a48, 2.1], fog: 0x15151f, fogD: 0.0011, cloud: 0, night: true, env: 1.4, exp: 1.45 },
  studio: { top: 0xf4f6f8, hor: 0xffffff, gnd: 0xb9bec4, sun: [0.4, 0.8, 0.5], sunCol: 0xffffff, sunI: 2.2, hemi: [0xffffff, 0xaab0b6, .6], fog: 0xd9dde1, fogD: 0.02, cloud: 0, env: 1, exp: 1 },
};
const C = (h) => new THREE.Color(h);

// ---- Gürültü ----
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= .5; } return s; };
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
function speckle(x, w, h, n, f, size = 1.5) { for (let i = 0; i < n; i++) { x.fillStyle = f(); const s = Math.random() * size + .5; x.fillRect(Math.random() * w, Math.random() * h, s, s); } }

export function makeSky(T) {
  const sun = new THREE.Vector3(...T.sun).normalize();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C(T.top) }, hor: { value: C(T.hor) }, gnd: { value: C(T.gnd) }, sun: { value: sun }, sc: { value: C(T.sunCol) }, cl: { value: T.cloud }, night: { value: T.night ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,gnd,sun,sc; uniform float cl,night;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.1+3.; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=v.y; vec3 c=mix(hor,top,pow(clamp(y,0.,1.),.5)); if(y<0.) c=mix(hor,gnd,clamp(-y*6.,0.,1.));
        float s=max(dot(v,sun),0.); c+=sc*(pow(s,8.)*.18+pow(s,90.)*.45)*(1.-night*.8); c+=sc*smoothstep(.9994,.9998,s)*(night>.5?1.2:14.);
        if(cl>0.&&y>0.02){ vec2 q=v.xz/(y+.12)*1.1; float k=fb(q+fb(q*.7)*.8); k=smoothstep(1.02-cl,1.25-cl*.8,k)*smoothstep(.02,.2,y); vec3 cc=mix(vec3(.72,.76,.82),vec3(1.05),smoothstep(.3,.8,fb(q*1.7+4.)))+sc*pow(s,6.)*.35; c=mix(c,cc,k*.85); }
        if(night>.5&&y>0.){ vec2 q=floor(vec2(atan(v.x,v.z)*420.,y*520.)); c+=vec3(step(.9988,h(q)))*h(q+3.)*y; }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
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

export function buildEnvironment(track, renderer, quality) {
  const theme = track.def.theme, T = THEMES[theme], scene = new THREE.Scene(), city = theme === 'city', R = rng(track.id.length * 977 + track.n);
  const n = track.n, half = track.half, upd = [], ani = renderer.capabilities.getMaxAnisotropy();
  scene.fog = new THREE.FogExp2(T.fog, T.fogD);
  scene.environment = envFromSky(renderer, T);
  const sky = makeSky(T); scene.add(sky);
  scene.add(new THREE.HemisphereLight(...T.hemi));
  const sun = new THREE.DirectionalLight(T.sunCol, T.sunI), sd = new THREE.Vector3(...T.sun).normalize();
  sun.castShadow = quality > 0; sun.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 10; sc.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);
  const std = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: .9, ...o }); m.envMapIntensity = o.envMapIntensity ?? T.env * .6; return m; };
  const mesh = (g, m, recv = true, cast = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = recv; o.castShadow = cast; scene.add(o); return o; };

  // ---- Yol ----
  const roadTex = canvasTex(1024, 1024, (x, w, h) => {
    x.fillStyle = city ? '#46484c' : '#77787a'; x.fillRect(0, 0, w, h);
    speckle(x, w, h, 60000, () => { const v = Math.random() < .5 ? 20 : 150; return `rgba(${v},${v},${v + 3},${Math.random() * .22})`; }, 2.4);
    for (const c of [.32, .68]) { const g = x.createLinearGradient((c - .2) * w, 0, (c + .2) * w, 0); g.addColorStop(0, 'rgba(18,18,20,0)'); g.addColorStop(.5, 'rgba(18,18,20,.30)'); g.addColorStop(1, 'rgba(18,18,20,0)'); x.fillStyle = g; x.fillRect((c - .2) * w, 0, .4 * w, h); }
    x.strokeStyle = 'rgba(15,15,16,.35)'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { x.beginPath(); let a = Math.random() * w, b = Math.random() * h; x.moveTo(a, b); for (let k = 0; k < 9; k++) x.lineTo(a += (Math.random() - .5) * 60, b += Math.random() * 26); x.stroke(); }
    x.fillStyle = 'rgba(238,238,232,.93)'; x.fillRect(.022 * w, 0, .013 * w, h); x.fillRect(.965 * w, 0, .013 * w, h);
  }, { aniso: ani });
  const bump = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); speckle(x, w, h, 40000, () => (Math.random() < .5 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.35)'), 2); }, { srgb: false }); bump.repeat.set(5, 5);
  mesh(ribbon(track, () => half, () => -half, { tile: 12 }), std({ map: roadTex, bumpMap: bump, bumpScale: .6, roughness: city ? .55 : .82, envMapIntensity: city ? .9 : .4 }));

  // ---- Bordürler ----
  const cr = C(0xc4161c), cw = C(0xe9e9e4), cb = C(0x1c5fa8), curve = new Float64Array(n);
  for (let i = 0; i < n; i++) { let k = 0; for (let j = -10; j <= 10; j++) { const q = track.K[(i + j + n) % n]; if (Math.abs(q) > Math.abs(k)) k = q; } curve[i] = k; }
  const kc = (i) => (Math.floor(i / 1.0) % 2 ? cw : theme === 'alpine' ? cr : city ? cr : cb), km = std({ vertexColors: true, roughness: .6 });
  const kerb = (s) => {
    const g = ribbon(track, (i) => (s > 0 ? half + 1.1 : -half), (i) => (s > 0 ? half : -half - 1.1), { ya: s > 0 ? .06 : .012, yb: s > 0 ? .012 : .06, color: kc, mask: (i) => Math.abs(curve[i]) > 1 / 170 }).toNonIndexed();
    const c = g.attributes.color; for (let i = 0; i < c.count; i += 6) for (let j = 1; j < 6; j++) c.setXYZ(i + j, c.getX(i), c.getY(i), c.getZ(i));
    g.computeVertexNormals(); mesh(g, km);
  }; kerb(1); kerb(-1);

  // ---- Kenar şeritleri ----
  const grassTex = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = city ? '#4b4d52' : '#8f9c62'; x.fillRect(0, 0, w, h);
    if (city) { speckle(x, w, h, 20000, () => `rgba(${Math.random() < .5 ? 0 : 200},200,200,.08)`); x.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 8; i++) { x.strokeRect(0, i * 64, w, 64); } }
    else for (let i = 0; i < 26000; i++) { const g = 80 + Math.random() * 100; x.fillStyle = `rgba(${g * .86},${g},${g * .45},.4)`; x.fillRect(Math.random() * w, Math.random() * h, 1.4, 3 + Math.random() * 5); }
  }, { aniso: ani });
  const vergeCol = theme === 'alpine' ? 0xa9c08c : theme === 'coast' ? 0xd6d29a : 0x9a9ca4, vm = std({ map: grassTex, color: vergeCol });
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
  const wm = std({ map: wallTex, side: THREE.DoubleSide, roughness: city ? .8 : .45, metalness: city ? 0 : .5 }), h0 = city ? 1.05 : .85;
  const fence = canvasTex(128, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(150,155,160,.9)'; x.lineWidth = 1.6; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke(); } x.fillStyle = '#707478'; x.fillRect(0, 0, 5, h); });
  const fm = new THREE.MeshStandardMaterial({ map: fence, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .6 });
  for (const s of [1, -1]) {
    const W = s > 0 ? track.WL : track.WR, lat = (i) => s * (W[i] + .05);
    vert(lat, -.1, h0, 8, wm, null, true);
    if (city) vert((i) => s * (W[i] + .15), h0, h0 + 2.2, 3, fm);
    // Dış virajlarda lastik duvarı
    if (!city) {
      const tyres = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#17181a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = i === 1 ? '#c22' : i === 3 ? '#ddd' : '#242628'; x.beginPath(); x.ellipse(i * 64 + 32, j * 32 + 16, 30, 13, 0, 0, 7); x.fill(); } });
      vert((i) => s * (W[i] - .15), -.1, 1.05, 2.6, std({ map: tyres, side: THREE.DoubleSide }), (i) => { let c = 0; for (let j = 6; j < 34; j += 4) c = Math.max(c, -s * track.K[(i - j + n) % n]); return c > 1 / 95; });
    }
  }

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
  const tg = new THREE.PlaneGeometry(1, 1, seg, seg).rotateX(-Math.PI / 2), tp = tg.attributes.position, tc = new Float32Array(tp.count * 3);
  const G1 = C(theme === 'coast' ? 0x9c9a5c : 0x5f7f42), G2 = C(theme === 'coast' ? 0x6f8348 : 0x47683a), RK = C(0x8a857c), SN = C(0xf2f6fa), SA = C(0xd9c79c), cc = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = cx + (warp(tp.getX(i) + .5) - .5) * sx, z = cz + (warp(tp.getZ(i) + .5) - .5) * sz, g = ground(x, z); tp.setXYZ(i, x, g.y, z);
    cc.copy(G1).lerp(G2, fbm(x * .02, z * .02));
    if (theme === 'alpine') { cc.lerp(RK, clamp((g.y - 85 + fbm(x * .03, z * .03) * 40) / 40, 0, 1)); cc.lerp(SN, clamp((g.y - 125 + fbm(x * .02, z * .02) * 50) / 30, 0, 1)); }
    if (theme === 'coast') { cc.lerp(RK, clamp((g.y - 60) / 80, 0, .6)); cc.lerp(SA, clamp((2.2 - g.y) / 2.5, 0, 1)); }
    if (city) cc.set(0x33353a); tc.set([cc.r, cc.g, cc.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.computeVertexNormals();
  const detail = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h); speckle(x, w, h, 9000, () => { const v = Math.random() * 255; return `rgba(${v},${v},${v},.25)`; }, 4); }); detail.repeat.set(sx / 14, sz / 14);
  mesh(tg, std({ vertexColors: true, map: detail, roughness: 1 }));

  if (theme === 'coast') {
    const nt = canvasTex(256, 256, (x, w, h) => { const im = x.createImageData(w, h), H = (a, b) => { const p = Math.PI * 2 / 256; let s = 0; for (const [kx, ky, q] of [[2, 3, 1], [5, -3, .7], [-7, 8, .5], [13, 5, .35], [-11, 17, .25], [23, -9, .2]]) s += Math.sin(a * p * kx + b * p * ky + kx) * q; return s; }; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = H(i + 1, j) - H(i - 1, j), dy = H(i, j + 1) - H(i, j - 1); im.data.set([128 - dx * 150, 128 - dy * 150, 255, 255], (j * w + i) * 4); } x.putImageData(im, 0, 0); }, { srgb: false }); nt.repeat.set(130, 130);
    const sea = mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x14506a, roughness: .16, metalness: .25, normalMap: nt, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 1 }), false); sea.position.set(cx, -.6, cz);
    upd.push((t) => { nt.offset.set(t * .012, t * .02); });
  }

  // ---- Ağaçlar ----
  const place = (count, min, max, fn) => { const out = []; let g = 0; while (out.length < count && g++ < count * 12) { const i = Math.floor(R() * n), s = R() < .5 ? 1 : -1, W = s > 0 ? track.WL[i] : track.WR[i], l = s * (W + min + R() ** 1.7 * (max - min)), x = track.X[i] + track.TZ[i] * l, z = track.Z[i] - track.TX[i] * l, q = near(x, z); if (q.d < q.w + min - 1) continue; const p = fn(x, z, q); if (p) out.push(p); } return out; };
  const inst = (g, m, list, cast = true) => { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = cast; o.receiveShadow = false; o.frustumCulled = false; scene.add(o); return o; };
  const jitter = (g, a) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 90)) - .5) * a; p.setXYZ(i, p.getX(i) * k, p.getY(i) + (k - 1) * .5, p.getZ(i) * k); } g.computeVertexNormals(); return g; };
  if (!city) {
    const tm = std({ vertexColors: true, roughness: 1, envMapIntensity: .25 }); const parts = [];
    if (theme === 'alpine') { parts.push({ g: new THREE.CylinderGeometry(.13, .2, 2, 6), m: mat4(0, 1, 0), c: 0x4a3524 }); for (let k = 0; k < 5; k++) parts.push({ g: jitter(new THREE.ConeGeometry(2.1 - k * .37, 2.7, 10, 1), .35), m: mat4(0, 2.4 + k * 1.45, 0, 0, k), c: [0x1f3d22, 0x25482a, 0x2b5230, 0x315b35, 0x3b683e][k] }); }
    else { parts.push({ g: new THREE.CylinderGeometry(.14, .24, 5, 7), m: mat4(0, 2.5, 0), c: 0x6b4f38 }); for (const [x, y, z, s, c] of [[0, 5.7, 0, 1.9, 0x3f6130], [1.4, 5.3, .4, 1.4, 0x365628], [-1.2, 5.4, .8, 1.5, 0x486c36], [.1, 5.2, -1.4, 1.5, 0x3a5c2c], [-.6, 6.4, -.3, 1.3, 0x55793f]]) parts.push({ g: jitter(new THREE.IcosahedronGeometry(1, 1), .3), m: mat4(x, y, z, 0, x, 0, s, s * .62, s), c }); }
    const list = place(quality > 1 ? (theme === 'alpine' ? 2600 : 900) : 700, 6, theme === 'alpine' ? 260 : 200, (x, z) => { const y = ground(x, z).y; if (y < 1.2 || y > 120) return null; const s = .8 + R() * .8; return mat4(x, y - .2, z, 0, R() * 6, 0, s, s * (.85 + R() * .4), s); });
    const f = inst(mergeGeoms(parts), tm, list), c = new THREE.Color(); list.forEach((_, i) => f.setColorAt(i, c.setHSL(.27, .1, .72 + R() * .28)));
    const bush = place(quality > 1 ? 900 : 300, 1.5, 40, (x, z) => { const y = ground(x, z).y, q = near(x, z); const yy = q.d < q.w + 12 ? lerp(track.Y[q.i] - .05, track.Y[q.i] - 1.5, (q.d - q.w) / 13) : y; if (yy < .3) return null; const s = .4 + R() * .8; return mat4(x, yy, z, 0, R() * 6, 0, s * 1.3, s, s * 1.2); });
    inst(mergeGeoms([{ g: jitter(new THREE.IcosahedronGeometry(1, 1), .5), c: theme === 'alpine' ? 0x3c5a30 : 0x66743c }]), tm, bush, false);
  }

  // ---- Şehir ----
  if (city) {
    const win = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if (Math.random() < .42) { x.fillStyle = ['#ffd9a0', '#ffe9c8', '#cfe2ff', '#ffc47a'][Math.floor(Math.random() * 4)]; x.globalAlpha = .35 + Math.random() * .65; x.fillRect(i * 32 + 7, j * 32 + 8, 18, 15); } x.globalAlpha = 1; });
    const wallC = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#7b7e88'; x.fillRect(0, 0, w, h); x.fillStyle = '#20242e'; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) x.fillRect(i * 32 + 7, j * 32 + 8, 18, 15); });
    const geos = [], pos = [], uv = [], nor = [], taken = [];
    place(quality > 1 ? 420 : 240, 13, 330, (x, z, q) => {
      const w = 14 + R() * 16, d = 14 + R() * 16; if (q.d < q.w + 5 + Math.max(w, d) * .75) return null; if (taken.some((b) => Math.hypot(b[0] - x, b[1] - z) < (b[2] + Math.max(w, d)) * .62)) return null; taken.push([x, z, Math.max(w, d)]);
      const far = clamp((q.d - 40) / 200, 0, 1), h = 10 + R() * 26 + far * R() * 80, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), a = Math.atan2(track.TX[q.i], track.TZ[q.i]); g.applyMatrix4(mat4(x, h / 2 - 1, z, 0, a));
      const U = g.attributes.uv, N = g.attributes.normal, ou = Math.floor(R() * 16) / 16; for (let i = 0; i < U.count; i++) { if (N.getY(i) > .5) U.setXY(i, .01, .01); else U.setXY(i, ou + U.getX(i) * Math.round(w / 3.2) / 16, U.getY(i) * Math.round(h / 3.4) / 16); }
      pos.push(...g.attributes.position.array); uv.push(...U.array); nor.push(...N.array); geos.push(1); return [x, z];
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    mesh(g, std({ map: wallC, emissiveMap: win, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: .7 }), false);
    // Sokak lambaları + yolda ışık havuzları
    const poles = [], heads = [], pools = [], glows = [], sp = Math.round(26 / track.ds);
    for (let i = 0, k = 0; i < n - sp / 2; i += sp, k++) {
      const s = k % 2 ? 1 : -1, l = s * ((s > 0 ? track.WL[i] : track.WR[i]) + .7), x = track.X[i] + track.TZ[i] * l, z = track.Z[i] - track.TX[i] * l, y = track.Y[i], a = Math.atan2(track.TX[i], track.TZ[i]);
      poles.push(mat4(x, y, z, 0, a + (s > 0 ? 0 : Math.PI), 0)); const hx = track.X[i] + track.TZ[i] * (l - s * 3), hz = track.Z[i] - track.TX[i] * (l - s * 3);
      heads.push(mat4(hx, y + 8.38, hz, 0, a)); pools.push(mat4(track.X[i] + track.TZ[i] * s * 2.5, y + .05, track.Z[i] - track.TX[i] * s * 2.5, -Math.atan(track.S[i]), a, 0)); glows.push(hx, y + 8.2, hz);
    }
    inst(mergeGeoms([{ g: new THREE.CylinderGeometry(.07, .12, 8.5, 7), m: mat4(0, 4.2, 0) }, { g: new THREE.CylinderGeometry(.05, .05, 3.2, 6), m: mat4(-1.5, 8.45, 0, 0, 0, Math.PI / 2) }]), std({ color: 0x4a4e55, metalness: .6, roughness: .5 }), poles, false);
    inst(new THREE.BoxGeometry(.9, .1, .35), new THREE.MeshBasicMaterial({ color: C(0xffd9a6).multiplyScalar(2.5) }), heads, false);
    const poolTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) { const v = Math.round(255 * (.5 + .5 * Math.cos(Math.PI * i / 10))); g.addColorStop(i / 10, `rgb(${v},${v},${v})`); } x.fillStyle = g; x.fillRect(0, 0, 128, 128); }, { repeat: false });
    const pm = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffb468, blending: THREE.AdditiveBlending, transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    inst(new THREE.PlaneGeometry(26, 34).rotateX(-Math.PI / 2), pm, pools, false).renderOrder = 1;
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
  const steel = std({ color: 0x3a3f45, metalness: .6, roughness: .45 });
  const gw = Math.max(track.WL[0], track.WR[0]) * 2 + 1, gan = new THREE.Group();
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 7.4, .5), steel); p.position.set(s * gw / 2, 3.7, 0); p.castShadow = true; gan.add(p); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(gw + .5, 1.7, .5), steel); top.position.y = 7; top.castShadow = true; gan.add(top);
  const title = canvasTex(1024, 96, (x, w, h) => { x.fillStyle = '#d8232a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = 'italic 900 70px "Arial Narrow",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('APEX TURISMO', w / 2, h / 2 + 4); for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) { x.fillRect(i * 16, j * 16, 16, 16); x.fillRect(w - 16 - i * 16, j * 16, 16, 16); } }, { repeat: false });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(gw - 2, 1.4), city ? new THREE.MeshBasicMaterial({ map: title }) : std({ map: title })); p.position.set(0, 7, s * .27); if (s < 0) p.rotation.y = Math.PI; gan.add(p); }
  const lamps = []; for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0x220404 })); o.position.set((i - 2) * .62, 5.75, -.32); gan.add(o); lamps.push(o); const b = new THREE.Mesh(new THREE.BoxGeometry(.56, .56, .2), std({ color: 0x101112 })); b.position.set((i - 2) * .62, 5.75, -.15); gan.add(b); }
  put(gan, frame(2, 0));
  // Tribün
  const crowd = canvasTex(512, 128, (x, w, h) => { x.fillStyle = '#30343a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const a = Math.random() * w, b = 14 + Math.floor(Math.random() * 4) * 30 + Math.random() * 6; x.fillStyle = `hsl(${Math.random() * 360},${15 + Math.random() * 40}%,${22 + Math.random() * 38}%)`; x.fillRect(a, b, 7, 14); x.fillStyle = '#d9a98a'; x.beginPath(); x.arc(a + 3.5, b - 3, 3.4, 0, 7); x.fill(); } });
  const stand = () => { const g = new THREE.Group(), L = 46; for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1 + k * .95, L), std({ color: 0x8d9298 })); b.position.set(k * 1.7, (1.1 + k * .95) / 2, 0); b.receiveShadow = true; g.add(b); const c = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.35), std({ map: crowd.clone(), emissive: city ? 0x333333 : 0, roughness: 1 })); c.material.map.repeat.set(2, .24); c.material.map.offset.set(k * .17, (k % 4) * .235 + .02); c.position.set(k * 1.7 - .1, 1.1 + k * .95 + .6, 0); c.rotation.y = -Math.PI / 2; g.add(c); } const r = new THREE.Mesh(new THREE.BoxGeometry(12, .22, L + 2), std({ color: 0xc8232c })); r.position.set(4.5, 10.6, 0); r.rotation.z = .09; r.castShadow = true; g.add(r); for (const z of [-20, 0, 20]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.25, 11, .25), steel); p.position.set(9.7, 5.5, z); g.add(p); } return g; };
  for (const off of [-30, 24]) { const i = ((Math.round(off / track.ds) % n) + n) % n, f = frame(i, track.WL[i] + 3.2, -.4), q = near(f.x + track.TZ[i] * 9, f.z - track.TX[i] * 9); if (q.d > q.w + 1) put(stand(), f); }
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
  return {
    scene, theme: T, night: !!T.night, sun, lamps,
    setLamps(k, green) { lamps.forEach((l, i) => l.material.color.set(green ? 0x18ff50 : i < k ? 0xff1a10 : 0x220404)); },
    update(t, f) { for (const u of upd) u(t); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(sd, 200); },
    dispose() { scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? [].concat(o.material) : []; for (const m of ms) { m.map?.dispose(); m.dispose(); } }); scene.environment?.dispose(); },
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
