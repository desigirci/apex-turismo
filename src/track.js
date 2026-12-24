// Pist geometrisi: kontrol noktalarından eşit aralıklı örneklere, yüzey sorgusu,
// yarış çizgisi ve hız profili. DOM'dan bağımsızdır.
import { G, clamp, lerp } from './physics.js';

// Noktalar: [x, z, yükseklik]
export const TRACKS = [
  { id: 'sahil', name: 'Mavi Koy Sahil Pisti', theme: 'coast', width: 12, wall: 15, start: 60, desc: 'Deniz kıyısında akıcı virajlar. Başlangıç için ideal.',
    pts: [[0, -100, 2], [0, 60, 2], [0, 220, 2], [0, 370, 3], [30, 465, 4], [115, 500, 6], [195, 450, 8], [215, 360, 9], [290, 300, 9], [390, 325, 8], [465, 265, 7],
      [445, 165, 6], [350, 125, 6], [305, 50, 5], [345, -45, 4], [435, -115, 3], [425, -215, 3], [320, -262, 2], [205, -225, 2], [115, -268, 2], [30, -225, 2]] },
  { id: 'dag', name: 'Karlıdağ Geçidi', theme: 'alpine', width: 11, wall: 12, start: 40, desc: 'Çam ormanında inişli çıkışlı, teknik bir dağ parkuru.',
    pts: [[0, -120, 10], [0, 40, 10], [5, 200, 12], [-30, 330, 18], [-125, 390, 25], [-165, 490, 32], [-95, 575, 38], [25, 560, 42], [110, 475, 44], [215, 480, 45], [290, 565, 47],
      [400, 575, 46], [460, 480, 42], [415, 385, 37], [300, 345, 32], [240, 260, 28], [300, 175, 25], [420, 170, 22], [500, 90, 18], [470, -20, 14], [360, -50, 11], [270, 15, 10], [180, 5, 9],
      [150, -100, 8], [190, -210, 8], [130, -300, 9], [30, -270, 10]] },
  { id: 'gece', name: 'Yedi Tepe Gece Parkuru', theme: 'city', width: 13, wall: 3.2, start: 60, desc: 'Işıklar altında, duvarlar arasında şehir içi yarış.',
    pts: [[0, -160, 3], [0, 0, 3], [0, 160, 3], [0, 300, 4], [12, 352, 4], [55, 372, 5], [140, 372, 6], [225, 372, 8], [268, 392, 8], [288, 440, 9], [308, 488, 9], [355, 505, 9], [440, 495, 8], [500, 440, 7],
      [505, 350, 6], [505, 230, 5], [485, 180, 5], [430, 160, 5], [330, 160, 5], [275, 140, 5], [255, 90, 4], [255, 0, 4], [280, -50, 4], [340, -85, 3], [395, -130, 3], [385, -205, 3], [320, -235, 3], [200, -235, 3], [70, -235, 3], [15, -215, 3]] },
  { id: 'bozkir', name: 'Bozkır Hız Halkası', theme: 'coast', width: 14, wall: 16, start: 60, sun: 1, desc: 'Uzun düzlükler, geniş virajlar. Güçlü motorların sahası.',
    pts: [[700, -260, 6], [700, -60, 6], [700, 160, 6], [700, 380, 7], [705, 520, 8], [765, 625, 9], [890, 650, 10], [1000, 585, 11], [1035, 460, 11], [1005, 335, 10], [1020, 215, 9], [1110, 135, 8], [1150, 20, 7],
      [1125, -130, 6], [1140, -290, 6], [1090, -425, 6], [960, -480, 6], [815, -465, 6], [725, -385, 6]] },
  { id: 'liman', name: 'Liman Sokakları', theme: 'city', width: 12, wall: 2.6, start: 60, desc: 'Dar, kısa ve affetmeyen gece pisti. Drift için biçilmiş.',
    pts: [[0, -150, 3], [0, 0, 3], [0, 130, 3], [8, 205, 3], [50, 240, 3], [115, 235, 3], [150, 195, 3], [160, 130, 3], [195, 85, 4], [255, 80, 4], [295, 40, 4], [292, -25, 4], [245, -65, 3], [185, -75, 3], [150, -115, 3], [145, -180, 3], [105, -225, 3], [45, -225, 3], [8, -200, 3]] },
];
export const CONDS = { day: 'Gündüz', dusk: 'Gün batımı', rain: 'Yağmur', night: 'Gece' };
/** Tema başına seçilebilir hava/saat koşulları */
export const condsFor = (theme) => (theme === 'city' ? ['night', 'rain'] : ['day', 'dusk', 'rain']);
/** 'sahil' veya ters yön için 'sahil-r' */
export const trackDef = (id) => { const rev = id.endsWith('-r'), d = TRACKS.find((t) => t.id === (rev ? id.slice(0, -2) : id)) || TRACKS[0]; return rev ? { ...d, id: d.id + '-r', name: d.name + ' (ters)', rev: true } : d; };

const mod = (a, n) => ((a % n) + n) % n;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}
export function smoothLoop(a, radius, passes = 1) {
  const n = a.length;
  let src = Float64Array.from(a);
  for (let p = 0; p < passes; p++) {
    const out = new Float64Array(n);
    let sum = 0;
    for (let j = -radius; j <= radius; j++) sum += src[mod(j, n)];
    for (let i = 0; i < n; i++) { out[i] = sum / (2 * radius + 1); sum += src[mod(i + radius + 1, n)] - src[mod(i - radius, n)]; }
    src = out;
  }
  return src;
}

export class Track {
  constructor(def) {
    this.def = def; this.id = def.id; this.name = def.name; this.half = def.width / 2;
    const P = def.pts, m = P.length, raw = [];
    for (let i = 0; i < m; i++) for (let k = 0; k < 60; k++) {
      const q = [0, 1, 2].map((c) => catmull(P[mod(i - 1, m)][c], P[i][c], P[(i + 1) % m][c], P[(i + 2) % m][c], k / 60));
      raw.push(q);
    }
    const cum = [0];
    for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[raw.length];
    const n = this.n = Math.round(total / 2); this.ds = total / n; this.length = total;
    let X = new Float64Array(n), Z = new Float64Array(n), Y = new Float64Array(n), j = 0;
    const s0 = 0;
    for (let i = 0; i < n; i++) {
      const s = s0 + i * this.ds; while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % raw.length];
      X[i] = lerp(a[0], b[0], t); Z[i] = lerp(a[1], b[1], t); Y[i] = lerp(a[2], b[2], t);
    }
    X = smoothLoop(X, 4, 2); Z = smoothLoop(Z, 4, 2); Y = smoothLoop(Y, 12, 3);
    // Başlangıç çizgisini 0. örneğe taşı
    const off = Math.round((def.start + 100) / this.ds), rot = (a) => Float64Array.from({ length: n }, (_, i) => a[(i + off) % n]);
    this.X = rot(X); this.Z = rot(Z); this.Y = rot(Y);
    if (def.rev) for (const k of ['X', 'Y', 'Z']) { const a = this[k]; this[k] = Float64Array.from({ length: n }, (_, i) => a[(n - i) % n]); }
    this.TX = new Float64Array(n); this.TZ = new Float64Array(n); this.K = new Float64Array(n); this.S = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = mod(i - 1, n), b = (i + 1) % n, dx = this.X[b] - this.X[a], dz = this.Z[b] - this.Z[a], l = Math.hypot(dx, dz);
      this.TX[i] = dx / l; this.TZ[i] = dz / l; this.S[i] = (this.Y[b] - this.Y[a]) / l;
    }
    for (let i = 0; i < n; i++) {
      const a = mod(i - 1, n), b = (i + 1) % n;
      this.K[i] = Math.asin(clamp(this.TX[b] * this.TZ[a] - this.TZ[b] * this.TX[a], -1, 1)) / (2 * this.ds);
    }
    this.K = smoothLoop(this.K, 3, 2);
    this.buildWalls();
    this.buildLine();
  }
  buildWalls() {
    const n = this.n, base = this.half + this.def.wall;
    const L = new Float64Array(n).fill(base), R = new Float64Array(n).fill(base);
    for (let i = 0; i < n; i++) {
      const k = this.K[i];
      if (k > 0.001) L[i] = Math.min(L[i], 0.8 / k); if (k < -0.001) R[i] = Math.min(R[i], 0.8 / -k);
      for (let j = 0; j < n; j += 2) {
        const d = Math.min(mod(i - j, n), mod(j - i, n)) * this.ds; if (d < 90) continue;
        const dx = this.X[j] - this.X[i], dz = this.Z[j] - this.Z[i], q = Math.hypot(dx, dz);
        if (q < 2 * base + 6) { const side = dx * this.TZ[i] - dz * this.TX[i] > 0 ? L : R; side[i] = Math.min(side[i], q / 2 - 1.5); }
      }
    }
    const fin = (a) => {
      const r = 8, mn = new Float64Array(n);
      for (let i = 0; i < n; i++) { let v = 1e9; for (let j = -r; j <= r; j++) v = Math.min(v, a[mod(i + j, n)]); mn[i] = Math.max(v, this.half + 1.2); }
      return smoothLoop(mn, r, 1);
    };
    this.WL = fin(L); this.WR = fin(R); // merkezden duvara uzaklık
  }
  /** En az eğrilikli yarış çizgisi (kaba ızgaradan inceye). */
  buildLine() {
    const n = this.n, lim = this.half - 1.35;
    let o = new Float64Array(n);
    for (const st of [16, 8, 4]) {
      const idx = []; for (let i = 0; i < n - st / 2; i += st) idx.push(i);
      const m = idx.length, v = idx.map((i) => o[i]);
      const px = (k) => this.X[idx[k]] + this.TZ[idx[k]] * v[k], pz = (k) => this.Z[idx[k]] - this.TX[idx[k]] * v[k];
      for (let it = 0; it < 500; it++) for (let k = 0; k < m; k++) {
        const a2 = mod(k - 2, m), a = mod(k - 1, m), b = (k + 1) % m, b2 = (k + 2) % m, i = idx[k];
        const tx = (-px(a2) + 4 * px(a) + 4 * px(b) - px(b2)) / 6, tz = (-pz(a2) + 4 * pz(a) + 4 * pz(b) - pz(b2)) / 6;
        const want = (tx - this.X[i]) * this.TZ[i] - (tz - this.Z[i]) * this.TX[i];
        v[k] = clamp(v[k] + (want - v[k]) * 0.9, -lim, lim);
      }
      for (let k = 0; k < m; k++) { const a = idx[k], b = k + 1 < m ? idx[k + 1] : n; for (let i = a; i < b; i++) o[i] = lerp(v[k], v[(k + 1) % m], (i - a) / (b - a)); }
    }
    o = smoothLoop(o, 3, 2);
    const x = new Float64Array(n), z = new Float64Array(n), k = new Float64Array(n), d = new Float64Array(n);
    for (let i = 0; i < n; i++) { x[i] = this.X[i] + this.TZ[i] * o[i]; z[i] = this.Z[i] - this.TX[i] * o[i]; }
    for (let i = 0; i < n; i++) {
      const a = mod(i - 3, n), b = (i + 3) % n;
      const ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      k[i] = Math.asin(clamp((bx * az - bz * ax) / (la * lb), -1, 1)) / ((la + lb) / 2); d[i] = lb / 3;
    }
    this.line = { o, x, z, k: smoothLoop(k, 3, 2), d };
  }
  /** Bir araç için yarış çizgisi üzerindeki hedef hızlar (m/s). */
  speedProfile(s, grip = 1) {
    const n = this.n, v = new Float64Array(n), { k, d } = this.line, mu = s.mu * (s.drive === 'FF' ? 0.85 : 0.89) * grip, cl = (s.clF + s.clR) / s.mass;
    for (let i = 0; i < n; i++) { const q = Math.abs(k[i]) - mu * cl; v[i] = q > 1e-5 ? Math.min(120, Math.sqrt(mu * G / q)) : 120; }
    const left = (i, u) => { const tot = mu * (G + cl * u * u), lat = u * u * Math.abs(k[i]); return Math.sqrt(Math.max(tot * tot - lat * lat, 0)); };
    for (let p = 0; p < 2; p++) {
      for (let i = n - 1; i >= 0; i--) { const b = (i + 1) % n, u = v[b], a = left(b, u) * 0.82 + s.drag * u * u / s.mass + G * this.S[i]; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * Math.max(a, 1) * d[i])); }
      for (let i = 0; i < n; i++) { const b = (i + 1) % n, u = Math.max(v[i], 8); const a = Math.min(left(i, u) * 0.7, s.hp * 735 * 0.82 / (s.mass * u)) - s.drag * u * u / s.mass - G * this.S[i]; v[b] = Math.min(v[b], Math.sqrt(Math.max(u * u + 2 * a * d[i], 64))); }
    }
    return v;
  }
  /** Dünya konumundan pist koordinatı. q.i önceki örnek ipucudur (-1: tüm pistte ara). */
  locate(x, z, q) {
    const n = this.n, D = (i) => (x - this.X[i]) ** 2 + (z - this.Z[i]) ** 2;
    let i = q.i;
    if (i === undefined || i < 0) { let b = 1e18; for (let j = 0; j < n; j++) { const e = D(j); if (e < b) { b = e; i = j; } } }
    else {
      let c = D(i);
      for (let g = 0; g < 60; g++) {
        const f = (i + 1) % n, r = mod(i - 1, n), df = D(f), dr = D(r);
        if (df < c && df <= dr) { i = f; c = df; } else if (dr < c) { i = r; c = dr; } else break;
      }
    }
    const dx = x - this.X[i], dz = z - this.Z[i], along = clamp(dx * this.TX[i] + dz * this.TZ[i], -this.ds, this.ds);
    q.i = i; q.s = mod(i * this.ds + along, this.length); q.lat = dx * this.TZ[i] - dz * this.TX[i];
    const o = along >= 0 ? (i + 1) % n : mod(i - 1, n);
    q.y = lerp(this.Y[i], this.Y[o], Math.abs(along) / this.ds);
    return q;
  }
  at(s, lat = 0) {
    const f = mod(s, this.length) / this.ds, i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f);
    const tx = lerp(this.TX[i], this.TX[j], t), tz = lerp(this.TZ[i], this.TZ[j], t);
    return { x: lerp(this.X[i], this.X[j], t) + tz * lat, z: lerp(this.Z[i], this.Z[j], t) - tx * lat, y: lerp(this.Y[i], this.Y[j], t), h: Math.atan2(tx, tz), i };
  }
}

/** Yüzey: 0 asfalt, 1 bordür, 2 çim/kaldırım */
export function surfaceAt(track, i, lat, out) {
  const a = Math.abs(lat), h = track.half;
  if (a <= h) { out.type = 0; out.mu = 1; out.drag = 0.012; }
  else if (a <= h + 1.1) { out.type = 1; out.mu = 0.95; out.drag = 0.016; }
  else if (track.def.theme === 'city') { out.type = 0; out.mu = 0.9; out.drag = 0.02; }
  else { out.type = 2; out.mu = 0.58; out.drag = 0.11; }
  return out;
}
