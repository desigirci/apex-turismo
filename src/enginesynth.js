// Motor sesi modeli: her silindirin egzoz darbesi -> manifold -> boru (yansımalı gecikme hattı) -> susturucu. DOM'dan bağımsızdır.
// Sonuç kusursuz dönen bir döngüdür: uyarım periyodiktir, hat kararlı hâle gelene dek döndürülür, son tur kaydedilir.

const TAU = Math.PI * 2;
/** Ateşleme düzeni: [faz (0-1 çevrim), egzoz hattı, manifold gecikmesi (ms)] */
const FIRE = {
  i4: [0, .25, .5, .75].map((p, i) => [p, 0, [.3, 0, .16, .42][i]]),
  i3: [0, 1 / 3, 2 / 3].map((p, i) => [p, 0, [.1, .28, 0][i]]),
  i6: [0, 1, 2, 3, 4, 5].map((i) => [i / 6, 0, [0, .08, .16, .22, .12, .04][i]]),
  v6: [0, 1, 2, 3, 4, 5].map((i) => [i / 6, i % 2, [0, .1, .22, .05, .3, .18][i]]),
  // Çapraz krank V8: toplam aralık eşit, her sıra kendi içinde düzensiz (guruldama)
  v8: [0, 1, 0, 0, 1, 0, 1, 1].map((b, i) => [i / 8, b, [0, .35, .1, .5, .2, .4, .05, .3][i]]),
  v8f: Array.from({ length: 8 }, (_, i) => [i / 8, i % 2, [0, .08, .05, .12, .02, .1, .07, .04][i]]),
  v10: Array.from({ length: 10 }, (_, i) => [i / 10, i % 2, [0, .1, .16, .06, .2, .12, .04, .18, .08, .14][i]]),
};
/** Araç karakterleri: pipe egzoz boyu (m), muff susturma (0-1), rasp sertlik, intake emiş payı */
export const VOICE = {
  marti: { f: 'i4', pipe: 2.7, muff: .72, rasp: .25, intake: .35, max: 7000 },
  poyraz: { f: 'i4', pipe: 2.3, muff: .6, rasp: .4, intake: .3, max: 7000, turbo: 1 },
  kuzgun: { f: 'i4', pipe: 1.9, muff: .42, rasp: .6, intake: .6, max: 8200 },
  bora: { f: 'i4', pipe: 2.1, muff: .45, rasp: .55, intake: .35, max: 7500, turbo: 1.2 },
  atmaca: { f: 'v6', pipe: 2.2, muff: .42, rasp: .5, intake: .4, max: 7600, turbo: 1 },
  yildirim: { f: 'v8', pipe: 2.6, muff: .3, rasp: .5, intake: .4, max: 6800 },
  simsek: { f: 'v10', pipe: 1.5, muff: .22, rasp: .8, intake: .6, max: 8800 },
  anka: { f: 'v8f', pipe: 1.15, muff: .1, rasp: 1, intake: .7, max: 9000, whine: 1 },
  karinca: { f: 'i3', pipe: 1.6, muff: .74, rasp: .3, intake: .3, max: 6200, turbo: .7 },
  turna: { f: 'i4', pipe: 2.9, muff: .78, rasp: .2, intake: .3, max: 6800 },
  kervan: { f: 'i4', pipe: 3, muff: .74, rasp: .25, intake: .3, max: 6000, turbo: .8 },
  yunus: { f: 'i4', pipe: 1.6, muff: .4, rasp: .65, intake: .75, max: 8000 },
  bulbul: { f: 'i4', pipe: 1.9, muff: .5, rasp: .6, intake: .6, max: 6500 },
  lodos: { f: 'i6', pipe: 2.3, muff: .42, rasp: .5, intake: .65, max: 7400 },
  kirlangic: { f: 'v8', pipe: 2.2, muff: .34, rasp: .45, intake: .5, max: 6200 },
  pasa: { f: 'v8', pipe: 3.2, muff: .66, rasp: .25, intake: .3, max: 5200 },
  hisar: { f: 'v6', pipe: 1.8, muff: .5, rasp: .45, intake: .45, max: 6500 },
  meltem: { f: 'i4', pipe: 2.6, muff: .58, rasp: .4, intake: .5, max: 7200 },
  katir: { f: 'v8', pipe: 3, muff: .5, rasp: .35, intake: .35, max: 5600 },
  findik: { f: 'i4', pipe: 2.6, muff: .68, rasp: .3, intake: .35, max: 6600 },
  imbat: { f: 'i4', pipe: 1.5, muff: .18, rasp: .9, intake: .9, max: 8200 },
  keci: { f: 'v6', pipe: 1.3, muff: .16, rasp: .9, intake: .8, max: 8800 },
  kasirga: { f: 'v8', pipe: 1.1, muff: .08, rasp: .85, intake: .8, max: 7600, whine: .8 },
  alev: { f: 'v8f', pipe: 1.7, muff: .26, rasp: .7, intake: .5, max: 8200, turbo: 1.3, whine: .4 },
};
const rnd = (s) => () => { s = (s * 48271) % 2147483647; return s / 2147483647; };

/** Tek devir/yük için döngü üretir. Dönüş: Float32Array (cycles tam çevrim). */
export function engineLoop(v, rpm, load, sr = 32000, dur = .8) {
  const cyc = 120 / rpm, cycles = Math.max(4, Math.round(dur / cyc)), n = Math.round(sr * cyc * cycles), F = FIRE[v.f], R = rnd(1 + Math.round(rpm) * 31 + F.length * 977 + (load > .5 ? 7 : 0));
  const ex = [new Float32Array(n), new Float32Array(n)], inn = new Float32Array(n), noise = new Float32Array(n); for (let i = 0; i < n; i++) noise[i] = R() * 2 - 1; const soft = new Float32Array(n); { let l = 0, m = 0; for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { l += (noise[i] - l) * .3; m += (l - m) * .3; soft[i] = m * 3; } }
  const A = .22 + load * .78, cylAmp = F.map(() => 1 - R() * .1), dur1 = Math.min(cyc * .30, .0052) * (1.15 - load * .25);
  for (let k = 0; k < cycles; k++) F.forEach(([ph, bank, dl], c) => {
    const jit = (R() - .5) * (load > .5 ? .003 : .012), t0 = ((k + ph + jit) * cyc + dl / 1000) * sr, a = A * cylAmp[c] * (load > .5 ? .93 + R() * .14 : .7 + R() * .6), L = dur1 * sr, e = ex[bank], m = Math.ceil(L * 3);
    const s0 = Math.floor(t0), fr = t0 - s0;
    for (let j = 0; j < m; j++) { const u = (j - fr) / L; if (u <= 0) continue; // Dik yükselen, üstel sönen basınç darbesi ve ardından ters emme dalgası
      const p = u < .05 ? u / .05 : Math.exp(-(u - .05) * 4.2), q = -.32 * Math.exp(-(((u - 1.15) / .42) ** 2)), i = ((s0 + j) % n + n) % n; e[i] += a * (p + q) + a * p * soft[(i + c * 1310) % n] * (.06 + v.rasp * .16 * load); }
    const w = cyc * .22 * sr, s1 = Math.floor(((k + ph + .5) * cyc) * sr); for (let j = 0; j < w; j++) { const i = (s1 + j) % n, h = Math.sin(Math.PI * j / w); inn[i] += h * h * (.35 + load * .65) * (.55 * Math.sin(Math.PI * 2 * j / w) + noise[(i * 3 + 17) % n] * .5); }
  });
  // Egzoz hattı: ses hızı ~ 520 m/s (sıcak gaz), açık uçtan ters işaretli yansıma
  const out = new Float32Array(n), hf = 1 - Math.exp(-TAU * (900 + (1 - v.muff) * 5200) / sr);
  ex.forEach((e, b) => {
    const D = Math.max(4, Math.round((v.pipe * (b ? 1.07 : 1)) * 2 / 520 * sr)), D2 = Math.max(3, Math.round(v.pipe * .37 * 2 / 520 * sr)), dl = new Float32Array(D), d2 = new Float32Array(D2); let i1 = 0, i2 = 0, lp = 0, lr = 0, l2 = 0, prev = 0, dc = 0, rl = 0; const refl = .52 - v.muff * .16; const E = (9 + v.rasp * 11) * (.55 + load * .45);
    for (let pass = 0; pass < 4; pass++) for (let i = 0; i < n; i++) {
      const back = dl[i1]; lr += (back - lr) * .42; const x = e[i] - lr * refl; dl[i1] = x; i1 = (i1 + 1) % D;
      const s = back - .38 * d2[i2]; d2[i2] = s; i2 = (i2 + 1) % D2;      // susturucu odası
      const y = s * (1 - refl * .5); lp += (y - lp) * hf; l2 += (lp - l2) * (hf * .9 + .1); const z = lp * (1 - v.muff * .6) + l2 * v.muff * .6; dc = z - prev + .985 * dc; rl += ((z - prev) * E - rl) * .42; const rad = rl; prev = z; if (pass === 3) out[i] += dc * .55 + rad; // egzoz ağzı yayılımı türevle orantılıdır
    }
  });
  // Emiş: rezonanslı kanal; mekanik ses: devirle artan ince gürültü
  { const f0 = 190 + v.intake * 130, w = TAU * f0 / sr, q = .965, a1 = 2 * q * Math.cos(w), a2 = -q * q; let y1 = 0, y2 = 0, h = 0; const g = v.intake * (.10 + load * .34), mg = .012 + .03 * rpm / 9000; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const y = inn[i] * (1 - q) + a1 * y1 + a2 * y2; y2 = y1; y1 = y; h += (noise[i] - h) * .35; if (pass) out[i] += y * g + (noise[i] - h) * mg * (.6 + .4 * Math.sin(TAU * i / n * cycles * F.length)); } }
  let e2 = 0; for (const y of out) e2 += y * y; const rms = Math.sqrt(e2 / n) || 1, tgt = .2 * (.55 + load * .45), dr = 1 + v.rasp * load * 1.6; for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / rms * tgt * dr * 1.5) / (1.5 * Math.pow(dr, .75));
  return out;
}
/** Devir noktaları; k nokta sayısı */
export const rpmPoints = (v, k) => Array.from({ length: k }, (_, i) => Math.round(1000 * Math.pow(v.max * .93 / 1000, i / (k - 1))));
