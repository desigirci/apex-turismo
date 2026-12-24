// Uygulama: kayıt, menüler, galeri, garaj ve oturum yönetimi.
import * as THREE from 'three';
import { buildSpec, perfPoints } from './physics.js';
import { CARS, carById, UPGRADES, upgradeCost, SETUP, PAINTS } from './cars.js';
import { TRACKS, Track } from './track.js';
import { buildStudio } from './environment.js';
import { buildCar, loadCar, carReady } from './carmodel.js';
import { loadScenery } from './scenery.js';
import { RIMS, RIM_COLORS, cleanPlate } from './cardetail.js';
import { Session, CAMS } from './session.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { fmt, drawMap } from './hud.js';
import { LICENSES, MEDALS, targets, medalFor } from './licenses.js';

const $ = (s) => document.querySelector(s), KEY = 'apex-turismo-1', nf = new Intl.NumberFormat('tr-TR'), cr = (v) => nf.format(v) + ' Kr';
const coarse = matchMedia('(pointer: coarse)').matches;
const fresh = () => ({ credits: 12000, car: 'marti', owned: { marti: { up: {}, setup: {}, color: carById('marti').color } }, plate: '34 APX 001', lic: {}, best: {}, ghosts: {}, wins: 0, set: { volume: .7, quality: coarse ? 1 : 2, tcs: true, abs: true, asm: true, auto: true, steer: true, line: true, cam: 0 }, last: { track: 'sahil', laps: 2, diff: 0 } });
let save = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) save = { ...save, ...s, set: { ...save.set, ...s.set } }; } catch { /* bozuk kayıt: sıfırdan başla */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { save.ghosts = {}; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* depolama kapalı */ } } };

const canvas = $('#view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { $('#ui').innerHTML = '<div class="panel"><h1>WebGL açılamadı</h1><p>Oyun 3B grafik için WebGL kullanır. Tarayıcı ayarlarından donanım hızlandırmayı aç veya başka bir tarayıcı dene.</p></div>'; throw new Error('WebGL yok'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const input = new Input(), audio = new Audio(); audio.vol = save.set.volume; addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock());
const tracks = {}, getTrack = (id) => (tracks[id] ||= new Track(TRACKS.find((t) => t.id === id)));
const mySpec = (id = save.car) => buildSpec(carById(id), save.owned[id]?.up, save.owned[id]?.setup);

// ---- Stüdyo ----
const studio = buildStudio(renderer), sCam = new THREE.PerspectiveCamera(32, 1, .1, 100); let shown = null, shownKey = '', session = null, spin = .6, drag = null;
let want = null; const lookOf = (id) => ({ rim: save.owned[id]?.rim || 0, rimC: save.owned[id]?.rimC || 0, plate: save.plate });
function show(id, color) {
  want = { id, color }; if (!carReady(id)) { loadCar(id).then(() => { if (want?.id === id) show(id, want.color); }, () => {}); return; }
  const look = lookOf(id), key = [id, look.rim, look.rimC, look.plate].join(); if (shownKey === key && shown) { shown.setPaint(color); return; } if (shown) { studio.turn.remove(shown.root); shown.dispose(); } shown = buildCar(carById(id), color, { look }); const c = carById(id); shown.root.position.z = -((c.L * (1 - c.fw)) - c.L * c.fw) / 2; shown.wheels[0].steer.rotation.y = shown.wheels[1].steer.rotation.y = .35; shown.setLights(false, false); studio.turn.add(shown.root); shownKey = key;
}
canvas.addEventListener('pointerdown', (e) => { if (!session) drag = e.clientX; }); addEventListener('pointermove', (e) => { if (drag !== null) { spin += (e.clientX - drag) * .008; drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; });

function size() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 1.6][save.set.quality]) * scale); renderer.setSize(w, h, false); sCam.aspect = w / h;
  if (w > 860) sCam.setViewOffset(w, h, -w * .17, 0, w, h); else sCam.setViewOffset(w, h, 0, h * .27, w, h); sCam.updateProjectionMatrix(); session?.resize(w, h);
}
addEventListener('resize', size);

// ---- Menü iskeleti ----
const ui = $('#ui'); let screen = 'home', back = null;
function page(name, html, { from = 'home', wide = false } = {}) {
  screen = name; back = name === 'home' ? null : from; ui.hidden = false; $('#touch').hidden = true; input.active = false;
  ui.innerHTML = `<header><button class="brand" data-go="home">APEX<b>TURISMO</b></button><div class="wallet"><span>${carById(save.car).name}</span><strong>${cr(save.credits)}</strong></div></header><main class="panel ${wide ? 'wide' : ''}" data-page="${name}">${back ? `<button class="backb" data-go="${back}">Geri</button>` : ''}${html}</main>`;
  ui.querySelector('main button:not(.backb), main a')?.focus({ preventScroll: true });
}
const go = { home, race: raceSetup, trial: trialSetup, license, dealer, garage, settings, help };
ui.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { audio.beep(660, .06, .08); go[b.dataset.go](); } });
const on = (sel, fn) => ui.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => { audio.beep(740, .05, .07); fn(el.dataset, el); }));

function home() {
  show(save.car, save.owned[save.car].color); const m = Object.values(save.lic).filter((x) => x.m >= 0).length;
  page('home', `<nav class="menu">
    <button data-go="race"><b>Yarış</b><span>6 araçlık gridde ödül için yarış</span></button>
    <button data-go="trial"><b>Zamana Karşı</b><span>Kendi hayaletini geç</span></button>
    <button data-go="license"><b>Lisans Merkezi</b><span>${m} / ${LICENSES.length} test geçildi</span></button>
    <button data-go="garage"><b>Garaj</b><span>Yükselt, ayarla, boya</span></button>
    <button data-go="dealer"><b>Galeri</b><span>${Object.keys(save.owned).length} / ${CARS.length} araca sahipsin</span></button>
    </nav><p class="foot"><button class="link" data-go="settings">Ayarlar</button><button class="link" data-go="help">Kontroller</button></p>`);
}
const trackCards = (sel) => `<div class="tracks">${TRACKS.map((t) => { const k = save.best[t.id + ':' + save.car]; return `<button class="track" data-track="${t.id}" aria-pressed="${t.id === sel}"><canvas width="220" height="220" data-map="${t.id}"></canvas><b>${t.name}</b><span>${nf.format(Math.round(getTrack(t.id).length))} m · ${t.desc}</span>${k ? `<em>En iyi turun ${fmt(k)}</em>` : ''}</button>`; }).join('')}</div>`;
const maps = () => ui.querySelectorAll('[data-map]').forEach((c) => { const m = drawMap(c.getContext('2d'), getTrack(c.dataset.map), 220, 220, 16); m.stroke('#1b2126', 6); });
const seg = (name, opts, val) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-${name}="${v}" aria-pressed="${v === val}">${l}</button>`).join('')}</div>`;
const DIFF = [{ n: 'Amatör', s: [.76, .85], pp: -30, p: 4000 }, { n: 'Yarı Pro', s: [.86, .92], pp: -5, p: 7000 }, { n: 'Pro', s: [.93, .99], pp: 15, p: 12000 }], SHARE = [1, .6, .4, .25, .15, .1];
const purse = (pos = 0) => { const L = save.last; return Math.round(DIFF[L.diff].p * (.55 + L.laps * .28) * getTrack(L.track).length / 2400 * (.7 + perfPoints(mySpec()) / 900) * SHARE[pos] / 100) * 100; };
function raceSetup() {
  show(save.car, save.owned[save.car].color); const L = save.last;
  page('race', `<h1>Yarış</h1>${trackCards(L.track)}<div class="row"><label>Tur</label>${seg('laps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], L.laps)}</div><div class="row"><label>Rakipler</label>${seg('diff', DIFF.map((d, i) => [i, d.n]), L.diff)}</div><p class="note">Rakipler aracının performansına (${perfPoints(mySpec())} PP) göre seçilir. Birincilik ödülü <strong>${cr(purse())}</strong></p><button class="cta" data-start>Gride geç</button>`, { wide: true });
  maps(); on('[data-track]', (d) => { L.track = d.track; store(); raceSetup(); }); on('[data-laps]', (d) => { L.laps = +d.laps; store(); raceSetup(); }); on('[data-diff]', (d) => { L.diff = +d.diff; store(); raceSetup(); }); on('[data-start]', startRace);
}
function trialSetup() {
  show(save.car, save.owned[save.car].color); const L = save.last; page('trial', `<h1>Zamana Karşı</h1>${trackCards(L.track)}<p class="note">Hareketli başlangıç. Dört tekerleğin birden pist dışına çıkarsa tur geçersiz sayılır.</p><button class="cta" data-start>Piste çık</button>`, { wide: true });
  maps(); on('[data-track]', (d) => { L.track = d.track; store(); trialSetup(); }); on('[data-start]', startTrial);
}
function license() {
  page('license', `<h1>Lisans Merkezi</h1><ul class="lic">${LICENSES.map((l, i) => { const r = save.lic[l.id], lock = i > 0 && !(save.lic[LICENSES[i - 1].id]?.m >= 0); return `<li><button data-lic="${l.id}" ${lock ? 'disabled' : ''}><i class="medal m${r?.m ?? -1}"></i><b>${l.name}</b><span>${lock ? 'Önceki testi geçince açılır' : `${carById(l.car).name} · ${l.desc}`}</span><em>${r?.t ? fmt(r.t) : ''}</em></button></li>`; }).join('')}</ul>`, { wide: true });
  on('[data-lic]', (d) => startLicense(LICENSES.find((l) => l.id === d.lic)));
}
const stats = (s) => { const b = (l, v, t) => `<div class="stat"><span>${l}</span><i style="--v:${Math.max(.03, Math.min(1, v))}"></i><b>${t}</b></div>`; return `<div class="stats">${b('Güç', s.hp / 850, Math.round(s.hp) + ' bg')}${b('Ağırlık', s.mass / 1800, nf.format(Math.round(s.mass - 75)) + ' kg')}${b('Tutunma', (s.mu - .8) / .9, s.mu.toFixed(2).replace('.', ',') + ' g')}${b('Yere basma', (s.clF + s.clR) / 2.6, Math.round((s.clF + s.clR) * 3086 / 9.81) + ' kg')}</div><p class="note">${{ FF: 'Önden çekiş', FR: 'Arkadan itiş', MR: 'Ortadan motor, arkadan itiş', AWD: 'Dört çeker' }[s.drive]} · ${s.ratios.length} ileri · <strong>${perfPoints(s)} PP</strong></p>`; };
let di = 0;
function dealer() {
  const c = CARS[di], own = save.owned[c.id]; show(c.id, own?.color ?? c.color); const s = buildSpec(c);
  page('dealer', `<h1>${c.name}</h1><p class="lead">${c.maker}. ${c.desc}</p>${stats(s)}<div class="pick"><button data-n="-1" aria-label="Önceki araç">Önceki</button><span>${di + 1} / ${CARS.length}</span><button data-n="1" aria-label="Sonraki araç">Sonraki</button></div>${own ? (save.car === c.id ? '<p class="note">Şu an bu aracı kullanıyorsun.</p>' : '<button class="cta" data-use>Bu araca geç</button>') : `<button class="cta" data-buy ${save.credits < c.price ? 'disabled' : ''}>Satın al: ${cr(c.price)}</button>${save.credits < c.price ? `<p class="note">${cr(c.price - save.credits)} daha gerekiyor. Yarış veya lisans ödülleriyle biriktir.</p>` : ''}`}`);
  on('[data-n]', (d) => { di = (di + +d.n + CARS.length) % CARS.length; dealer(); }); on('[data-use]', () => { save.car = c.id; store(); dealer(); });
  on('[data-buy]', () => { if (save.credits < c.price) return; save.credits -= c.price; save.owned[c.id] = { up: {}, setup: {}, color: c.color }; save.car = c.id; store(); dealer(); });
}
function garage() {
  const c = carById(save.car), o = save.owned[save.car]; show(save.car, o.color); const s = mySpec();
  page('garage', `<h1>${c.name}</h1>${Object.keys(save.owned).length > 1 ? `<div class="chips">${Object.keys(save.owned).map((id) => `<button data-car="${id}" aria-pressed="${id === save.car}">${carById(id).name}</button>`).join('')}</div>` : ''}${stats(s)}
    <h2>Yükseltmeler</h2><div class="ups">${UPGRADES.map((u) => { const l = o.up[u.key] || 0, p = upgradeCost(c, u, l), mx = l >= 3; return `<div><b>${u.name}</b><span>${u.steps[l]}</span><button data-up="${u.key}" ${mx || save.credits < p ? 'disabled' : ''}>${mx ? 'En üst' : `${cr(p)}`}</button><small>${mx ? '' : u.desc}</small></div>`; }).join('')}</div>
    <h2>Ayarlar</h2><div class="sets">${SETUP.map((q) => `<label><b>${q.name}</b><span>${q.lo}</span><input type="range" min="-4" max="4" step="1" value="${o.setup[q.key] || 0}" data-set="${q.key}"><span>${q.hi}</span></label>`).join('')}</div>
    <h2>Boya</h2><div class="paints">${PAINTS.map((p) => `<button data-paint="${p}" style="--c:#${p.toString(16).padStart(6, '0')}" aria-pressed="${p === o.color}" aria-label="Renk #${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <h2>Jant</h2><div class="chips">${RIMS.map((r, i) => `<button data-rim="${i}" aria-pressed="${i === (o.rim || 0)}">${r}</button>`).join('')}</div>${o.rim ? `<div class="paints">${RIM_COLORS.map(([nm, p], i) => `<button data-rimc="${i}" style="--c:#${p.toString(16).padStart(6, '0')}" aria-pressed="${i === (o.rimC || 0)}" aria-label="${nm} jant"></button>`).join('')}</div>` : ''}
    <h2><label for="plate">Plaka</label></h2><input id="plate" class="plate" maxlength="10" autocomplete="off" spellcheck="false" value="${cleanPlate(save.plate)}">`);
  const keep = (f) => { const y = $('main').scrollTop; f(); store(); garage(); $('main').scrollTop = y; };
  on('[data-up]', (d) => { const u = UPGRADES.find((q) => q.key === d.up), l = o.up[d.up] || 0, p = upgradeCost(c, u, l); if (l < 3 && save.credits >= p) keep(() => { save.credits -= p; o.up[d.up] = l + 1; }); });
  on('[data-rim]', (d) => keep(() => { o.rim = +d.rim; })); on('[data-rimc]', (d) => keep(() => { o.rimC = +d.rimc; }));
  $('#plate').addEventListener('change', (e) => { save.plate = cleanPlate(e.target.value).trim() || '34 APX 001'; e.target.value = save.plate; store(); show(save.car, o.color); });
  on('[data-paint]', (d) => keep(() => { o.color = +d.paint; })); on('[data-car]', (d) => keep(() => { save.car = d.car; })); ui.querySelectorAll('[data-set]').forEach((i) => i.addEventListener('change', () => { o.setup[i.dataset.set] = +i.value; store(); }));
}
const TOG = [['auto', 'Otomatik vites'], ['line', 'Sürüş çizgisi'], ['abs', 'ABS'], ['tcs', 'Çekiş kontrolü (TCS)'], ['asm', 'Savrulma önleyici (ASM)'], ['steer', 'Direksiyon yardımı']];
function settings() {
  const s = save.set; page('settings', `<h1>Ayarlar</h1><div class="row"><label>Grafik</label>${seg('q', [[0, 'Düşük'], [1, 'Orta'], [2, 'Yüksek']], s.quality)}</div><div class="row"><label>Kamera</label>${seg('cam', CAMS.map((n, i) => [i, n]), s.cam)}</div><div class="row"><label for="vol">Ses</label><input id="vol" type="range" min="0" max="1" step=".05" value="${s.volume}"></div><div class="togs">${TOG.map(([k, n]) => `<button role="switch" aria-checked="${s[k]}" data-tog="${k}">${n}<i></i></button>`).join('')}</div><p class="foot"><button class="link" data-wipe>İlerlemeyi sıfırla</button></p>`);
  on('[data-q]', (d) => { s.quality = +d.q; scale = 1; slow = 0; store(); size(); settings(); }); on('[data-cam]', (d) => { s.cam = +d.cam; store(); settings(); }); on('[data-tog]', (d) => { s[d.tog] = !s[d.tog]; store(); settings(); }); $('#vol').addEventListener('input', (e) => { s.volume = +e.target.value; audio.setVolume(s.volume); store(); });
  on('[data-wipe]', (d, el) => { if (el.dataset.sure) { save = fresh(); store(); shownKey = ''; home(); } else { el.dataset.sure = 1; el.textContent = 'Tüm araçlar ve krediler silinecek. Onaylamak için tekrar bas.'; } });
}
function help() { page('help', `<h1>Kontroller</h1><table><tr><th>Gaz / Fren ve geri</th><td><kbd>↑</kbd> <kbd>↓</kbd> veya <kbd>W</kbd> <kbd>S</kbd></td></tr><tr><th>Direksiyon</th><td><kbd>←</kbd> <kbd>→</kbd> veya <kbd>A</kbd> <kbd>D</kbd></td></tr><tr><th>El freni</th><td><kbd>Boşluk</kbd></td></tr><tr><th>Vites (manuel)</th><td><kbd>E</kbd> yukarı, <kbd>Q</kbd> aşağı</td></tr><tr><th>Kamera / Arkaya bak</th><td><kbd>C</kbd> / <kbd>B</kbd></td></tr><tr><th>Piste dön / Duraklat</th><td><kbd>R</kbd> / <kbd>Esc</kbd></td></tr></table><p class="note">Gamepad takılıysa analog direksiyon, tetiklerle gaz ve fren otomatik çalışır.</p><h2>Araç modelleri</h2><p class="note">Daniel Zhabotinsky ve Khronos Group (CC BY 4.0), Unity Fan (CC0). <a href="assets/cars/LICENSES.md" target="_blank" rel="noopener">Kaynaklar ve lisanslar</a></p><h2>Pist ve çevre</h2><p class="note">Gökyüzü, ağaç, zemin ve cephe görselleri Poly Haven ve ambientCG kaynaklıdır (CC0). <a href="assets/env/LICENSES.md" target="_blank" rel="noopener">Kaynaklar ve lisanslar</a></p><h2>İpucu</h2><p class="note">Lastik göstergesi sarıya dönünce tutunma sınırındasın. Kırmızıda kayıyorsun: gazı veya direksiyonu azalt. Freni düz çizgide yap, dönerken bırak.</p>`); }

// ---- Oturumlar ----
let redo = null;
async function launch(opts, again) {
  redo = again; ui.hidden = false; ui.innerHTML = `<div class="load"><b>${opts.track.name}</b><span>Pist hazırlanıyor</span></div>`; await new Promise((r) => setTimeout(r, 60));
  try { await Promise.all([loadScenery(opts.track.def.theme), ...opts.grid.map((g) => loadCar(g.car.id))]); } catch { ui.innerHTML = '<div class="load"><b>Pist yüklenemedi</b><span>Bağlantını kontrol edip sayfayı yenile</span></div>'; return; }
  if (session) { session.dispose(); session = null; }
  session = new Session({ renderer, audio, input, settings: save.set, onEnd: (r) => ended(opts, r), onReplayEnd: () => { audio.mute(true); ended(opts, opts.res, true); }, ...opts }); audio.mute(false);
  size(); input.clear(); input.active = true; ui.hidden = true; ui.innerHTML = ''; $('#touch').hidden = !coarse; canvas.focus();
}
const NAMES = ['K. Aydın', 'S. Demir', 'E. Yıldız', 'M. Kaya', 'B. Arslan'];
function rivals() {
  const D = DIFF[save.last.diff], pp = perfPoints(mySpec()) + D.pp, all = [];
  for (const c of CARS) for (let l = 0; l <= 3; l++) { const s = buildSpec(c, { engine: l, tyre: l, weight: l, susp: l }); all.push({ c, s, d: Math.abs(perfPoints(s) - pp) }); }
  all.sort((a, b) => a.d - b.d); const pool = [], seen = {}; for (const a of all) { if ((seen[a.c.id] || 0) < 2 && (pool.length < 5)) { seen[a.c.id] = (seen[a.c.id] || 0) + 1; pool.push(a); } }
  return pool.map((a, i) => ({ car: a.c, spec: a.s, color: PAINTS.filter((p) => p !== save.owned[save.car].color)[(i * 3 + 1) % (PAINTS.length - 1)], name: NAMES[i], look: { plate: ['06 KAY 61', '35 SDM 07', '16 EYZ 24', '61 MKY 53', '07 BAR 42'][i], rim: a.c.id === 'anka' ? 0 : [1, 0, 2, 3, 0][i], rimC: [1, 0, 4, 0, 0][i], suit: [0x1d3f7a, 0xe6e6e2, 0x1d6b3e, 0xe0801c, 0x2a2c32][i], helmet: [0xf0b81c, 0xc8202c, 0xf2f2ee, 0x15171b, 0x1f6fd6][i] }, skill: D.s[1] - (D.s[1] - D.s[0]) * i / 4 }));
}
const meEntry = () => ({ car: carById(save.car), spec: mySpec(), color: save.owned[save.car].color, look: lookOf(save.car), name: 'Sen', player: true });
function startRace() { const g = rivals(); g.splice(4, 0, meEntry()); launch({ track: getTrack(save.last.track), mode: 'race', laps: save.last.laps, grid: g }, startRace); }
function startTrial() { const id = save.last.track, k = id + ':' + save.car; launch({ track: getTrack(id), mode: 'trial', grid: [meEntry()], ghost: save.ghosts[k] || null, onLap: (l, g) => { if (g) { save.ghosts[k] = g; save.best[k] = g.t; store(); } } }, startTrial); }
function startLicense(l) { const track = getTrack(l.track), c = carById(l.car), t = targets(l, track); launch({ track, mode: 'license', lic: { ...l, t }, grid: [{ car: c, spec: buildSpec(c), color: c.color, name: 'Sen', player: true }] }, () => startLicense(l)); }

function overlay(html) { ui.hidden = false; $('#touch').hidden = true; input.active = false; ui.innerHTML = `<div class="over"><section class="panel">${html}</section></div>`; ui.querySelector('button')?.focus(); }
const quit = (to) => { if (session) { session.dispose(); session = null; } audio.mute(false); renderer.toneMappingExposure = 1; size(); go[to](); };
function ended(opts, r, again = false) {
  opts.res = r; let head = '', body = ''; const to = opts.mode === 'license' ? 'license' : 'race';
  if (opts.mode === 'race') {
    if (!again) { r.prize = purse(r.pos - 1); save.credits += r.prize; if (r.pos === 1) save.wins++; const k = opts.track.id + ':' + save.car; if (r.best < (save.best[k] || Infinity)) save.best[k] = r.best; store(); r.rows = session.world.order().map((e) => ({ n: e.name, c: e.car.name, t: e.finished ? e.finishTime : null, me: e.player })); }
    head = r.pos === 1 ? 'Birinci oldun' : `${r.pos}. sıra`; body = `<table class="res">${r.rows.map((q, i) => `<tr class="${q.me ? 'me' : ''}"><td>${i + 1}</td><td>${q.n}</td><td>${q.c}</td><td>${q.t ? fmt(q.t) : 'yolda'}</td></tr>`).join('')}</table><p class="note">En iyi tur ${fmt(r.best)}. Ödül <strong>${cr(r.prize)}</strong></p>`;
  } else {
    const l = opts.lic, m = r.fail ? -1 : medalFor(r.time, l.t), old = save.lic[l.id];
    if (!again) { r.prize = 0; if (m >= 0 && (!old || old.m < 0 || m < old.m)) { const val = (q) => (q < 0 || q === undefined ? 0 : [1, .6, .35][q]); r.prize = Math.round(l.prize * (val(m) - val(old?.m)) / 100) * 100; save.credits += r.prize; } if (!r.fail) save.lic[l.id] = { m: old && old.m >= 0 ? (m < 0 ? old.m : Math.min(old.m, m)) : m, t: Math.min(old?.t || Infinity, r.time) }; store(); }
    head = r.fail ? 'Test başarısız' : m < 0 ? 'Süre yetmedi' : `${MEDALS[m]} madalya`; body = `<p class="lead">${r.fail || fmt(r.time)}</p><p class="note">Altın ${fmt(l.t[0])} · Gümüş ${fmt(l.t[1])} · Bronz ${fmt(l.t[2])}${r.prize ? `<br>Ödül <strong>${cr(r.prize)}</strong>` : ''}</p>`;
  }
  overlay(`<h1>${head}</h1>${body}<div class="acts"><button class="cta" data-out="${to}">Devam</button><button data-rep>Tekrarı izle</button><button data-again>Yeniden dene</button></div>`); on('[data-out]', (d) => quit(d.out)); on('[data-again]', () => redo());
  on('[data-rep]', () => { ui.hidden = true; ui.innerHTML = ''; input.clear(); input.active = true; audio.mute(false); session.startReplay(); });
}
function pause() {
  if (!session || session.paused || session.phase === 'done' || session.phase === 'replay') return; session.paused = true; audio.mute(true);
  overlay(`<h1>Duraklatıldı</h1><div class="acts"><button class="cta" data-res>Devam et</button><button data-again>Baştan başla</button>${session.mode === 'trial' && session.frames.length > 60 ? '<button data-rep>Tekrarı izle</button>' : ''}<button data-out>Çık</button></div>`);
  on('[data-res]', resume); on('[data-again]', () => redo()); on('[data-out]', () => quit(session.mode)); on('[data-rep]', () => { ui.hidden = true; ui.innerHTML = ''; input.clear(); input.active = true; audio.mute(false); const s = session; s.onReplayEnd = () => quit('trial'); s.startReplay(); });
}
function resume() { if (!session) return; ui.hidden = true; ui.innerHTML = ''; session.paused = false; audio.mute(false); input.clear(); input.active = true; $('#touch').hidden = !coarse; canvas.focus(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---- Döngü ----
// Kare hızı düşükse çözünürlüğü kademeli azalt
let slow = 0, scale = 1;
function adapt(dt) { if (dt > .022) slow += dt; else slow = Math.max(0, slow - dt * 1.5); if (slow > 2 && scale > .55) { slow = 0; scale *= .85; size(); } }
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; input.poll();
  if (session) { if (session.phase !== 'replay' && input.hit('pause')) { if (session.paused) resume(); else pause(); } session?.update(dt); if (session && !session.paused && session.t > 1 && dt < .099 && !document.hidden) adapt(dt); }
  else { if (input.hit('pause') && back) go[back](); if (drag === null) spin += dt * .14; studio.turn.rotation.y = spin; const n = sCam.aspect < 1; sCam.position.set(0, 1.75, n ? 13.5 : 9.6); sCam.lookAt(0, .55, 0); renderer.render(studio.scene, sCam); }
}
size(); home(); requestAnimationFrame(frame);
window.apex = { get session() { return session; }, get save() { return save; }, tick(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) session?.update(dt); }, ff(sec) { const s = session; for (let i = 0; i < sec * 240 && s.phase === 'run'; i++) { s.world.step(); if (s.mode === 'trial') s.record(); s.rules(); } s.world.hits.length = 0; }, startRace, startTrial, startLicense, LICENSES };
