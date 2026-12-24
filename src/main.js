// Uygulama: kayıt, menüler, galeri, garaj ve oturum yönetimi.
import * as THREE from 'three';
import { buildSpec, perfPoints } from './physics.js';
import { CARS, MAKERS, carById, UPGRADES, upgradeCost, SETUP, PAINTS } from './cars.js';
import { TRACKS, CONDS, condsFor, trackDef, Track } from './track.js';
import { buildStudio } from './environment.js';
import { buildCar, loadCar, carReady } from './carmodel.js';
import { loadScenery } from './scenery.js';
import { RIMS, RIM_COLORS, cleanPlate } from './cardetail.js';
import { Session, CAMS } from './session.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { fmt, drawMap } from './hud.js';
import { Post } from './post.js';
import { usedLot, sellValue, SERVICES, addWear, freshCond, condText, LOT_DAYS } from './market.js';
import { CUPS, MISSIONS, DRIFTS, POINTS, driftMedal } from './events.js';
import { LICENSES, MEDALS, targets, medalFor } from './licenses.js';

const $ = (s) => document.querySelector(s), KEY = 'apex-turismo-1', nf = new Intl.NumberFormat('tr-TR'), cr = (v) => nf.format(v) + ' Kr';
let coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(any-pointer: fine)').matches) || /[?&]touch\b/.test(location.search);
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !coarse) { coarse = true; if (session && !session.paused) showTouch(); } }, true);
const fresh = () => ({ credits: 12000, car: 'marti', owned: { marti: { up: {}, setup: {}, color: carById('marti').color, c: freshCond() } }, day: 0, sold: {}, cups: {}, cup: null, miss: {}, drift: {}, drag: {}, plate: '34 APX 001', lic: {}, best: {}, ghosts: {}, wins: 0, set: { volume: .7, quality: coarse ? 1 : 3, blur: true, touch: 'slide', autogas: false, vib: true, v: 3, tcs: true, abs: true, asm: true, auto: true, steer: true, line: true, cam: 0 }, last: { track: 'sahil', laps: 2, diff: 0, rev: false, cond: 'day' } });
let save = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) save = { ...save, ...s, set: { ...save.set, ...s.set }, last: { ...save.last, ...s.last } }; if (s && !(s.set?.v >= 3)) { save.set.v = 3; if (!coarse && s.set?.quality === 2) save.set.quality = 3; } for (const o of Object.values(save.owned)) o.c ||= freshCond(); } catch { /* bozuk kayıt: sıfırdan başla */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { save.ghosts = {}; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* depolama kapalı */ } } };

const canvas = $('#view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { $('#ui').innerHTML = '<div class="panel"><h1>WebGL açılamadı</h1><p>Oyun 3B grafik için WebGL kullanır. Tarayıcı ayarlarından donanım hızlandırmayı aç veya başka bir tarayıcı dene.</p></div>'; throw new Error('WebGL yok'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const input = new Input(), audio = new Audio(); audio.vol = save.set.volume; addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock());
const tracks = {}, getTrack = (id) => (tracks[id] ||= new Track(trackDef(id)));
// owned anahtarı araç kimliği veya aynı modelden ikinci araç için 'kimlik#n'; model m alanında
const mid = (k = save.car) => save.owned[k]?.m || k.split('#')[0], myCar = () => carById(mid()), mine = () => save.owned[save.car];
const mySpec = (k = save.car) => { const o = save.owned[k]; return buildSpec(carById(mid(k)), o?.up, o?.setup, o?.c); }, pp = (s) => perfPoints(s);
const addCar = (id, o = {}) => { let k = id, n = 2; while (save.owned[k]) k = `${id}#${n++}`; save.owned[k] = { m: id, up: {}, setup: {}, color: carById(id).color, c: freshCond(), ...o }; return k; };
const trackId = () => save.last.track + (save.last.rev ? '-r' : ''), condOf = (id, c) => { const l = condsFor(trackDef(id).theme); return l.includes(c) ? c : l[0]; }, bestKey = (tid, car, cond) => `${tid}:${car}${cond === 'rain' ? ':rain' : ''}`;
const thumb = (id) => `<img src="assets/cars/thumb/${id}.webp" alt="" loading="lazy" width="112" height="58">`;

// ---- Stüdyo ----
const studio = buildStudio(renderer), sCam = new THREE.PerspectiveCamera(32, 1, .1, 100); let shown = null, shownKey = '', session = null, spin = .6, drag = null;
let want = null; const lookOf = (k) => ({ rim: save.owned[k]?.rim || 0, rimC: save.owned[k]?.rimC || 0, dirt: save.owned[k]?.c?.dirt || 0, plate: save.plate }), showMine = () => show(mid(), mine().color, lookOf(save.car));
function show(id, color, look = { plate: save.plate }) {
  want = { id, color, look }; if (!carReady(id)) { loadCar(id).then(() => { if (want?.id === id) show(id, want.color, want.look); }, () => {}); return; }
  const key = [id, look.rim, look.rimC, look.plate, (look.dirt || 0).toFixed(2)].join(); if (shownKey === key && shown) { shown.setPaint(color); return; } if (shown) { studio.turn.remove(shown.root); shown.dispose(); } shown = buildCar(carById(id), color, { look }); const c = carById(id); shown.root.position.z = -((c.L * (1 - c.fw)) - c.L * c.fw) / 2; shown.wheels[0].steer.rotation.y = shown.wheels[1].steer.rotation.y = .35; shown.setLights(false, false); studio.turn.add(shown.root); shownKey = key;
}
canvas.addEventListener('pointerdown', (e) => { if (!session) drag = e.clientX; }); addEventListener('pointermove', (e) => { if (drag !== null) { spin += (e.clientX - drag) * .008; drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; });

function size() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? [1, 1.35, 1.5, 1.5][save.set.quality] : [1, 1.25, 1.25, 1.35][save.set.quality]) * scale); renderer.setSize(w, h, false); sCam.aspect = w / h;
  if (h <= 500 && w > h) sCam.setViewOffset(w, h, -w * .28, 0, w, h); else if (w > 860) sCam.setViewOffset(w, h, -w * .17, 0, w, h); else sCam.setViewOffset(w, h, 0, h * .27, w, h); sCam.updateProjectionMatrix(); session?.resize(w, h);
}
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));
const post = new Post(renderer); let cap = 3; if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) cap = 0;
const fxq = () => Math.min(save.set.quality, cap);

// ---- Menü iskeleti ----
const ui = $('#ui'); let screen = 'home', back = null;
function page(name, html, { from = 'home', wide = false } = {}) {
  screen = name; back = name === 'home' ? null : from; ui.hidden = false; $('#touch').hidden = true; input.active = false;
  // Aynı sayfa yeniden çizilince (hava, tur, filtre seçimi) liste yerinde kalsın.
  const key = (m) => m ? m.dataset.page + '|' + (m.querySelector('h1')?.textContent || '') : '', was = $('main', ui), old = key(was), y = was?.scrollTop || 0;
  ui.innerHTML = `<header><button class="brand" data-go="home">APEX<b>TURISMO</b></button><div class="wallet"><span>${myCar().name}</span><strong>${cr(save.credits)}</strong></div></header><main class="panel ${wide ? 'wide' : ''}" data-page="${name}">${back ? `<button class="backb" data-go="${back}">Geri</button>` : ''}${html}</main>`;
  if (y && old === key($('main', ui))) $('main', ui).scrollTop = y;
  ui.querySelector('main button:not(.backb), main a')?.focus({ preventScroll: true });
}
const go = { home, race: hub, single, trial: trialSetup, cups, miss: missions, drift: drifts, license, dealer, used, garage, settings, help };
ui.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { audio.beep(660, .06, .08); go[b.dataset.go](); } });
const on = (sel, fn) => ui.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => { audio.beep(740, .05, .07); fn(el.dataset, el); }));

const daysLeft = () => LOT_DAYS - save.day % LOT_DAYS;
function home() {
  showMine(); const m = Object.values(save.lic).filter((x) => x.m >= 0).length;
  page('home', `<nav class="menu">
    <button data-go="race"><b>Yarışlar</b><span>${save.cup ? `${CUPS.find((c) => c.id === save.cup.id).name} sürüyor` : 'Şampiyona, eleme, drift, görev, 400 metre'}</span></button>
    <button data-go="license"><b>Lisans Merkezi</b><span>${m} / ${LICENSES.length} test geçildi</span></button>
    <button data-go="garage"><b>Garaj</b><span>${Object.keys(save.owned).length} araç · yükselt, bakım yap, sat</span></button>
    <button data-go="dealer"><b>Sıfır Araç</b><span>Beş markanın yeni modelleri</span></button>
    <button data-go="used"><b>İkinci El</b><span>${daysLeft()} gün sonra ilanlar yenilenir</span></button>
    </nav><p class="foot"><button class="link" data-go="settings">Ayarlar</button><button class="link" data-go="help">Kontroller</button><span class="note" style="margin:6px 0">${save.day + 1}. gün</span></p>`);
}
const trackCards = (sel, only) => `<div class="tracks">${TRACKS.filter((t) => !only || only.includes(t.id)).map((t) => { const k = save.best[bestKey(t.id + (save.last.rev ? '-r' : ''), mid(), save.last.cond)]; return `<button class="track" data-track="${t.id}" aria-pressed="${t.id === sel}"><canvas width="220" height="220" data-map="${t.id}"></canvas><b>${t.name}</b><span>${nf.format(Math.round(getTrack(t.id).length))} m · ${t.desc}</span>${k ? `<em>${fmt(k)}</em>` : ''}</button>`; }).join('')}</div>`;
const condRow = (tid) => `<div class="row"><label>Hava</label>${seg('cond', condsFor(trackDef(tid).theme).map((c) => [c, CONDS[c]]), condOf(tid, save.last.cond))}</div>`, revRow = () => `<div class="row"><label>Yön</label>${seg('rev', [[0, 'Normal'], [1, 'Ters']], +save.last.rev)}</div>`;
const maps = () => ui.querySelectorAll('[data-map]').forEach((c) => { const m = drawMap(c.getContext('2d'), getTrack(c.dataset.map), 220, 220, 16); m.stroke('#1b2126', 6); });
const seg = (name, opts, val) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-${name}="${v}" aria-pressed="${v === val}">${l}</button>`).join('')}</div>`;
const DIFF = [{ n: 'Amatör', s: [.76, .85], pp: -30, p: 4000 }, { n: 'Yarı Pro', s: [.86, .92], pp: -5, p: 7000 }, { n: 'Pro', s: [.93, .99], pp: 15, p: 12000 }], SHARE = [1, .6, .4, .25, .15, .1];
const purse = (pos = 0, laps = save.last.laps, tid = trackId()) => { const L = save.last; return Math.round(DIFF[L.diff].p * (.55 + laps * .28) * getTrack(tid).length / 2400 * (.7 + pp(mySpec()) / 900) * SHARE[pos] / 100) * 100; };
const KINDS = {
  std: { n: 'Tek Yarış', laps: [1, 2, 3, 5], d: 'Altı araçlık klasik grid.' },
  elim: { n: 'Eleme', d: 'Her 26 saniyede sonuncu elenir. Son kalan kazanır.', w: 3 },
  endur: { n: 'Dayanıklılık', laps: [5, 8, 12], d: 'Lastikler aşınır; kaydıran kaybeder.', mul: 1.35 },
  drag: { n: '400 Metre', d: 'Bire bir kalkış. Manuel viteste şansın artar.', w: .1, only: ['sahil', 'gece', 'bozkir'] },
};
let kind = 'std';
function hub() {
  showMine(); const cn = CUPS.filter((c) => save.cups[c.id]).length, mn = MISSIONS.filter((m) => save.miss[m.id]).length, dn = DRIFTS.filter((d) => save.drift[d.id]?.m >= 0).length;
  page('race', `<h1>Yarışlar</h1><div class="hub">
    <button data-go="cups"><b>Şampiyonalar</b><span>${cn} / ${CUPS.length} kupa kazanıldı. Ödül araçları burada.</span></button><button data-k="std"><b>Tek Yarış</b><span>${KINDS.std.d}</span></button>
    <button data-go="miss"><b>Görevler</b><span>${mn} / ${MISSIONS.length} tamam. Hazır araçla herkesi geç.</span></button><button data-k="elim"><b>Eleme</b><span>${KINDS.elim.d}</span></button>
    <button data-go="drift"><b>Drift</b><span>${dn} / ${DRIFTS.length} madalya. Kay, puan topla.</span></button><button data-k="drag"><b>400 Metre</b><span>${KINDS.drag.d}</span></button>
    <button data-go="trial"><b>Zamana Karşı</b><span>Kendi hayaletini geç.</span></button><button data-k="endur"><b>Dayanıklılık</b><span>${KINDS.endur.d}</span></button></div>`, { wide: true });
  on('[data-k]', (d) => { kind = d.k; single(); });
}
function lapsFor() { const K = KINDS[kind]; return K.laps ? (K.laps.includes(save.last.laps) ? save.last.laps : K.laps[1]) : 0; }
function prizeFor(pos = 0) { const K = KINDS[kind]; return Math.round(purse(pos, K.w ?? lapsFor() * (K.mul || 1)) / 100) * 100; }
function bindTrack(again) { const L = save.last; maps(); on('[data-track]', (d) => { L.track = d.track; store(); again(); }); on('[data-cond]', (d) => { L.cond = d.cond; store(); again(); }); on('[data-rev]', (d) => { L.rev = !!+d.rev; store(); again(); }); }
function single() {
  showMine(); const L = save.last, K = KINDS[kind]; if (K.only) { L.rev = false; if (!K.only.includes(L.track)) L.track = 'sahil'; }
  page('single', `<h1>${K.n}</h1><p class="lead">${K.d}</p>${trackCards(L.track, K.only)}${K.only ? '' : revRow()}${condRow(L.track)}${K.laps ? `<div class="row"><label>Tur</label>${seg('laps', K.laps.map((n) => [n, String(n)]), lapsFor())}</div>` : ''}<div class="row"><label>Rakipler</label>${seg('diff', DIFF.map((d, i) => [i, d.n]), L.diff)}</div><p class="note">Rakipler aracının performansına (${pp(mySpec())} PP) göre seçilir. Birincilik ödülü <strong>${cr(prizeFor())}</strong></p><button class="cta" data-start>${kind === 'drag' ? 'Çizgiye geç' : 'Gride geç'}</button>`, { wide: true, from: 'race' });
  bindTrack(single); on('[data-laps]', (d) => { L.laps = +d.laps; store(); single(); }); on('[data-diff]', (d) => { L.diff = +d.diff; store(); single(); }); on('[data-start]', startRace);
}
function trialSetup() {
  showMine(); const L = save.last; page('trial', `<h1>Zamana Karşı</h1>${trackCards(L.track)}${revRow()}${condRow(L.track)}<p class="note">Hareketli başlangıç. Dört tekerleğin birden pist dışına çıkarsa tur geçersiz sayılır.</p><button class="cta" data-start>Piste çık</button>`, { wide: true, from: 'race' });
  bindTrack(trialSetup); on('[data-start]', startTrial);
}
const elig = (c, k = save.car) => c.ok(carById(mid(k)), pp(mySpec(k)));
function cups() {
  showMine(); page('cups', `<h1>Şampiyonalar</h1>${save.cup ? `<button class="cta" data-cont>Devam et: ${CUPS.find((c) => c.id === save.cup.id).name}, ${save.cup.i + 1}. yarış</button><p class="note"></p>` : ''}<ul class="list plain">${CUPS.map((c) => { const w = save.cups[c.id], any = Object.keys(save.owned).some((k) => elig(c, k)); return `<li><button data-cup="${c.id}"><i class="medal m${w ? w - 1 : -1}"></i><b>${c.name}</b><span class="${any ? '' : 'tag'}">${c.req} · ${c.races.length} yarış${c.prizeCar && w !== 1 ? ` · ödül: ${carById(c.prizeCar).name}` : ''}</span><em>${cr(c.bonus)}</em></button></li>`; }).join('')}</ul>`, { wide: true, from: 'race' });
  on('[data-cup]', (d) => cupPage(CUPS.find((c) => c.id === d.cup))); on('[data-cont]', startCupRace);
}
function cupPage(c) {
  showMine(); const ok = elig(c), alt = Object.keys(save.owned).filter((k) => k !== save.car && elig(c, k));
  page('cup', `<h1>${c.name}</h1><p class="lead">Şart: ${c.req}. Yarış başına birinciye ${cr(c.prize)}, şampiyona ${cr(c.bonus)}${c.prizeCar ? (save.cups[c.id] === 1 ? '' : ` ve <strong>${carById(c.prizeCar).name}</strong>`) : ''}.</p><table>${c.races.map(([t, l, w], i) => `<tr><th>${i + 1}</th><td>${trackDef(t).name}</td><td>${l} tur</td><td>${CONDS[w]}</td></tr>`).join('')}</table><p class="note">Puanlar: ${POINTS.join(', ')}</p>${ok ? `<button class="cta" data-start>${myCar().name} ile katıl</button>` : `<p class="note"><strong>${myCar().name}</strong> (${pp(mySpec())} PP) bu şampiyonaya uymuyor.</p>`}${alt.length ? `<h2>Uygun araçların</h2>${strip(alt)}` : ok ? '' : `<p class="note">Uygun bir araç almak için <button class="link" data-go="dealer">sıfır araçlara</button> veya <button class="link" data-go="used">ikinci ele</button> bak.</p>`}${save.cup ? '<p class="note">Yeni şampiyonaya başlarsan sürmekte olan iptal olur.</p>' : ''}`, { wide: true, from: 'cups' });
  on('[data-start]', () => { save.cup = { id: c.id, i: 0, car: save.car, pts: [0, 0, 0, 0, 0, 0], riv: pickRivals(c) }; store(); startCupRace(); }); on('[data-car]', (d) => { save.car = d.car; store(); cupPage(c); });
}
function missions() {
  page('miss', `<h1>Görevler</h1><p class="lead">Rakipler önden çıkar. Bitişe birinci var.</p><ul class="list">${MISSIONS.map((m, i) => { const lock = i > 1 && !save.miss[MISSIONS[i - 2].id]; return `<li><button data-m="${m.id}" ${lock ? 'disabled' : ''}>${thumb(m.car)}<b>${m.name}</b><span>${lock ? `Önce: ${MISSIONS[i - 2].name}` : `${carById(m.car).name}, ${trackDef(m.track).name}, ${CONDS[m.cond]}. ${m.desc}`}</span><em>${save.miss[m.id] ? 'Tamam' : cr(m.prize)}</em></button></li>`; }).join('')}</ul>`, { wide: true, from: 'race' });
  on('[data-m]', (d) => startMission(MISSIONS.find((m) => m.id === d.m)));
}
function drifts() {
  showMine(); page('drift', `<h1>Drift</h1><p class="lead">Kendi aracınla bir tur. Kayma açısı ve hız puan yazar, kesintisiz kaydıkça çarpan büyür. Duvar ve pist dışı zinciri siler.</p><ul class="list plain">${DRIFTS.map((q) => { const r = save.drift[q.id]; return `<li><button data-d="${q.id}"><i class="medal m${r?.m ?? -1}"></i><b>${q.name}</b><span>${trackDef(q.track).name}, ${CONDS[q.cond]} · altın ${nf.format(q.gold)}</span><em>${r ? nf.format(r.s) : ''}</em></button></li>`; }).join('')}</ul><p class="note">${myCar().name}: ${{ FF: 'önden çekişle drift zordur, el frenini kullan.', FR: 'arkadan itiş, drift için ideal.', MR: 'ortadan motorlu, ani savrulur.', AWD: 'dört çeker, bol gaz ister.' }[myCar().drive]} Çekiş kontrolü ve ASM bu modda kapanır.</p>`, { wide: true, from: 'race' });
  on('[data-d]', (d) => startDrift(DRIFTS.find((q) => q.id === d.d)));
}
function license() {
  page('license', `<h1>Lisans Merkezi</h1><ul class="lic">${LICENSES.map((l, i) => { const r = save.lic[l.id], lock = i > 0 && !(save.lic[LICENSES[i - 1].id]?.m >= 0); return `<li><button data-lic="${l.id}" ${lock ? 'disabled' : ''}><i class="medal m${r?.m ?? -1}"></i><b>${l.name}</b><span>${lock ? 'Önceki testi geçince açılır' : `${carById(l.car).name} · ${l.desc}`}</span><em>${r?.t ? fmt(r.t) : ''}</em></button></li>`; }).join('')}</ul>`, { wide: true });
  on('[data-lic]', (d) => startLicense(LICENSES.find((l) => l.id === d.lic)));
}
const stats = (s) => { const b = (l, v, t) => `<div class="stat"><span>${l}</span><i style="--v:${Math.max(.03, Math.min(1, v))}"></i><b>${t}</b></div>`; return `<div class="stats">${b('Güç', s.hp / 850, Math.round(s.hp) + ' bg')}${b('Ağırlık', s.mass / 1800, nf.format(Math.round(s.mass - 75)) + ' kg')}${b('Tutunma', (s.mu - .8) / .9, s.mu.toFixed(2).replace('.', ',') + ' g')}${b('Yere basma', (s.clF + s.clR) / 2.6, Math.round((s.clF + s.clR) * 3086 / 9.81) + ' kg')}</div><p class="note">${{ FF: 'Önden çekiş', FR: 'Arkadan itiş', MR: 'Ortadan motor, arkadan itiş', AWD: 'Dört çeker' }[s.drive]} · ${s.ratios.length} ileri · <strong>${perfPoints(s)} PP</strong></p>`; };
const strip = (keys) => `<div class="strip">${keys.map((k) => `<button data-car="${k}" aria-pressed="${k === save.car}">${thumb(mid(k))}<span>${carById(mid(k)).name}<br>${pp(mySpec(k))} PP</span></button>`).join('')}</div>`;
const facts = (c) => `${c.year} · ${c.maker} · ${{ FF: 'önden çekiş', FR: 'arkadan itiş', MR: 'orta motor', AWD: 'dört çeker' }[c.drive]}`;
const need = (p) => (save.credits < p ? `<p class="note">${cr(p - save.credits)} daha gerekiyor. Yarış, görev ve lisans ödülleriyle biriktir ya da garajdan araç sat.</p>` : '');
let maker = '';
function dealer() {
  const L = CARS.filter((c) => c.sale === 'new' && (!maker || c.maker === maker)).sort((a, b) => a.price - b.price); show(L[0].id, L[0].color);
  page('dealer', `<h1>Sıfır Araç</h1><div class="chips"><button data-mk="" aria-pressed="${!maker}">Tümü</button>${MAKERS.filter((m) => CARS.some((c) => c.maker === m && c.sale === 'new')).map((m) => `<button data-mk="${m}" aria-pressed="${m === maker}">${m}</button>`).join('')}</div><ul class="list">${L.map((c) => `<li><button data-id="${c.id}">${thumb(c.id)}<b>${c.name}</b><span>${facts(c)}</span><em>${cr(c.price)}<small>${pp(buildSpec(c))} PP</small></em></button></li>`).join('')}</ul>`, { wide: true });
  on('[data-mk]', (d) => { maker = d.mk; dealer(); }); on('[data-id]', (d) => offer(carById(d.id)));
}
function offer(c, col = c.color) {
  show(c.id, col); page('offer', `<h1>${c.name}</h1><p class="lead">${facts(c)}. ${c.desc}</p>${stats(buildSpec(c))}<h2>Renk</h2><div class="paints">${[c.color, ...PAINTS.filter((p) => p !== c.color)].map((p) => `<button data-paint="${p}" style="--c:#${p.toString(16).padStart(6, '0')}" aria-pressed="${p === col}" aria-label="Renk #${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div><button class="cta" data-buy ${save.credits < c.price ? 'disabled' : ''}>Satın al: ${cr(c.price)}</button>${need(c.price)}`, { from: 'dealer' });
  on('[data-paint]', (d) => offer(c, +d.paint)); on('[data-buy]', () => { if (save.credits < c.price) return; save.credits -= c.price; save.car = addCar(c.id, { color: col }); store(); garage(); });
}
const lotSold = () => { const w = Math.floor(save.day / LOT_DAYS); if (save.sold.w !== w) save.sold = { w, k: [] }; return save.sold.k; };
let ageF = 0; const AGES = [['Tümü', 0, 9999], ['Klasik', 0, 1981], ["80'ler ve 90'lar", 1982, 1999], ['2000 sonrası', 2000, 9999]];
function used() {
  const sold = lotSold(), [, a, b] = AGES[ageF], L = usedLot(save.day).filter((l) => { const y = carById(l.id).year; return y >= a && y <= b; });
  if (L[0]) show(L[0].id, L[0].color, { dirt: L[0].c.dirt, plate: '34 IEL 26' });
  page('used', `<h1>İkinci El</h1><div class="chips">${AGES.map(([n], i) => `<button data-age="${i}" aria-pressed="${i === ageF}">${n}</button>`).join('')}</div><ul class="list">${L.map((l) => { const c = carById(l.id), s = sold.includes(l.k); return `<li><button data-l="${l.k}" ${s ? 'disabled' : ''}>${thumb(l.id)}<b>${c.name}</b><span>${l.legend ? '<span class="tag">Nadir</span> · ' : ''}${c.year} · ${nf.format(l.c.km)} km · ${condText(l.c)}</span><em>${s ? 'Satıldı' : cr(l.price)}<small>${pp(buildSpec(c, {}, {}, l.c))} PP</small></em></button></li>`; }).join('') || '<li class="note">Bu yaş grubunda ilan yok.</li>'}</ul><p class="note">İlanlar ${daysLeft()} gün sonra yenilenir. Her etkinlik bir gün sürer.</p>`, { wide: true });
  on('[data-age]', (d) => { ageF = +d.age; used(); }); on('[data-l]', (d) => usedOffer(L.find((l) => l.k === d.l)));
}
const bar = (n, v) => `<div class="stat"><span>${n}</span><i style="--v:${Math.max(.03, 1 - v)}"></i><b>%${Math.round(100 - v * 100)}</b></div>`;
function usedOffer(l) {
  const c = carById(l.id); show(l.id, l.color, { dirt: l.c.dirt, plate: '34 IEL 26' });
  page('usedOffer', `<h1>${c.name}</h1><p class="lead">${facts(c)}, ${nf.format(l.c.km)} km. “${l.note}”</p>${bar('Motor', l.c.eng)}${bar('Şasi', l.c.body)}${bar('Yağ', l.c.oil)}${stats(buildSpec(c, {}, {}, l.c))}<p class="note">${c.desc}${c.sale === 'new' ? ` Sıfırı ${cr(c.price)}.` : ''}</p><button class="cta" data-buy ${save.credits < l.price ? 'disabled' : ''}>Satın al: ${cr(l.price)}</button>${need(l.price)}`, { from: 'used' });
  on('[data-buy]', () => { if (save.credits < l.price || lotSold().includes(l.k)) return; save.credits -= l.price; lotSold().push(l.k); save.car = addCar(l.id, { color: l.color, c: { ...l.c } }); store(); garage(); });
}
function garage() {
  const c = myCar(), o = mine(), keys = Object.keys(save.owned), K = o.c; showMine(); const s = mySpec(), val = sellValue(o, c.id), busy = save.cup?.car === save.car;
  page('garage', `<h1>${c.name}</h1>${keys.length > 1 ? strip(keys) : ''}<p class="note">${facts(c)} · ${nf.format(Math.round(K.km))} km · ${condText(K)}</p>${stats(s)}
    <h2>Yükseltmeler</h2><div class="ups">${UPGRADES.map((u) => { const l = o.up[u.key] || 0, p = upgradeCost(c, u, l), mx = l >= 3; return `<div><b>${u.name}</b><span>${u.steps[l]}</span><button data-up="${u.key}" ${mx || save.credits < p ? 'disabled' : ''}>${mx ? 'En üst' : `${cr(p)}`}</button><small>${mx ? '' : u.desc}</small></div>`; }).join('')}</div>
    <h2>Bakım</h2><div class="ups">${SERVICES.map((q) => { const v = K[q.field], p = q.cost(c, K), ok = v > .03; return `<div><b>${q.name}</b><span>%${Math.round(100 - v * 100)}</span><button data-sv="${q.key}" ${!ok || save.credits < p ? 'disabled' : ''}>${ok ? cr(p) : 'Gerek yok'}</button><small>${ok ? q.desc : ''}</small></div>`; }).join('')}</div>
    <h2>Ayarlar</h2><div class="sets">${SETUP.map((q) => `<label><b>${q.name}</b><span>${q.lo}</span><input type="range" min="-4" max="4" step="1" value="${o.setup[q.key] || 0}" data-set="${q.key}"><span>${q.hi}</span></label>`).join('')}</div>
    <h2>Boya</h2><div class="paints">${PAINTS.map((p) => `<button data-paint="${p}" style="--c:#${p.toString(16).padStart(6, '0')}" aria-pressed="${p === o.color}" aria-label="Renk #${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <h2>Jant</h2><div class="chips">${RIMS.map((r, i) => `<button data-rim="${i}" aria-pressed="${i === (o.rim || 0)}">${r}</button>`).join('')}</div>${o.rim ? `<div class="paints">${RIM_COLORS.map(([nm, p], i) => `<button data-rimc="${i}" style="--c:#${p.toString(16).padStart(6, '0')}" aria-pressed="${i === (o.rimC || 0)}" aria-label="${nm} jant"></button>`).join('')}</div>` : ''}
    <h2><label for="plate">Plaka</label></h2><input id="plate" class="plate" maxlength="10" autocomplete="off" spellcheck="false" value="${cleanPlate(save.plate)}">
    <h2>Satış</h2><p class="note">${keys.length < 2 ? 'Tek aracını satamazsın.' : busy ? 'Bu araç süren şampiyonada kayıtlı.' : `Bugünkü değeri ${cr(val)}.`}</p><div class="acts"><button data-sell ${keys.length < 2 || busy ? 'disabled' : ''}>Aracı sat</button></div>`);
  const keep = (f) => { const m = $('main'), y = m.scrollTop, x = $('.strip')?.scrollLeft || 0; f(); store(); garage(); $('main').scrollTop = y; if ($('.strip')) $('.strip').scrollLeft = x; };
  on('[data-up]', (d) => { const u = UPGRADES.find((q) => q.key === d.up), l = o.up[d.up] || 0, p = upgradeCost(c, u, l); if (l < 3 && save.credits >= p) keep(() => { save.credits -= p; o.up[d.up] = l + 1; }); });
  on('[data-sv]', (d) => { const q = SERVICES.find((x) => x.key === d.sv), p = q.cost(c, K); if (save.credits >= p) keep(() => { save.credits -= p; K[q.field] = 0; }); });
  on('[data-sell]', (d, el) => { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = `${c.name} ${cr(val)} karşılığında satılacak. Onaylamak için tekrar bas.`; return; } save.credits += val; delete save.owned[save.car]; save.car = Object.keys(save.owned)[0]; store(); garage(); });
  on('[data-rim]', (d) => keep(() => { o.rim = +d.rim; })); on('[data-rimc]', (d) => keep(() => { o.rimC = +d.rimc; }));
  $('#plate').addEventListener('change', (e) => { save.plate = cleanPlate(e.target.value).trim() || '34 APX 001'; e.target.value = save.plate; store(); showMine(); });
  on('[data-paint]', (d) => keep(() => { o.color = +d.paint; })); on('[data-car]', (d) => keep(() => { save.car = d.car; })); ui.querySelectorAll('[data-set]').forEach((i) => i.addEventListener('change', () => { o.setup[i.dataset.set] = +i.value; store(); }));
}
const TOG = [['auto', 'Otomatik vites'], ['line', 'Sürüş çizgisi'], ['abs', 'ABS'], ['tcs', 'Çekiş kontrolü (TCS)'], ['asm', 'Savrulma önleyici (ASM)'], ['steer', 'Direksiyon yardımı'], ['blur', 'Hareket bulanıklığı']];
const TOUCH = [['slide', 'Sürgü'], ['btn', 'Oklar'], ['tilt', 'Eğim']];
const touchCfg = () => { Object.assign(input.touch, { mode: save.set.touch, auto: save.set.autogas, vib: save.set.vib }); const t = $('#touch'); t.dataset.m = save.set.touch; t.classList.toggle('manual', !save.set.auto); };
function settings() {
  const s = save.set; page('settings', `<h1>Ayarlar</h1><div class="row"><label>Grafik</label>${seg('q', [[0, 'Düşük'], [1, 'Orta'], [2, 'Yüksek'], [3, 'Ultra']], s.quality)}</div>${coarse ? `<div class="row"><label>Direksiyon</label>${seg('touch', TOUCH, s.touch)}</div>` : ''}<div class="row"><label>Kamera</label>${seg('cam', CAMS.map((n, i) => [i, n]), s.cam)}</div><div class="row"><label for="vol">Ses</label><input id="vol" type="range" min="0" max="1" step=".05" value="${s.volume}"></div><div class="togs">${[...TOG, ...(coarse ? [['autogas', 'Otomatik gaz'], ['vib', 'Titreşim']] : [])].map(([k, n]) => `<button role="switch" aria-checked="${s[k]}" data-tog="${k}">${n}<i></i></button>`).join('')}</div><p class="foot"><button class="link" data-wipe>İlerlemeyi sıfırla</button></p>`);
  on('[data-q]', (d) => { s.quality = +d.q; scale = 1; slow = 0; cap = Math.max(cap && 3, 0); store(); size(); settings(); }); on('[data-cam]', (d) => { s.cam = +d.cam; store(); settings(); }); on('[data-tog]', (d) => { const y = $('main').scrollTop; s[d.tog] = !s[d.tog]; store(); touchCfg(); settings(); $('main').scrollTop = y; }); on('[data-touch]', async (d) => { if (d.touch === 'tilt' && !(await input.askTilt())) { settings(); return; } s.touch = d.touch; store(); touchCfg(); settings(); }); $('#vol').addEventListener('input', (e) => { s.volume = +e.target.value; audio.setVolume(s.volume); store(); });
  on('[data-wipe]', (d, el) => { if (el.dataset.sure) { save = fresh(); store(); touchCfg(); shownKey = ''; home(); } else { el.dataset.sure = 1; el.textContent = 'Tüm araçlar ve krediler silinecek. Onaylamak için tekrar bas.'; } });
}
function help() { page('help', `<h1>Kontroller</h1><table><tr><th>Gaz / Fren ve geri</th><td><kbd>↑</kbd> <kbd>↓</kbd> veya <kbd>W</kbd> <kbd>S</kbd></td></tr><tr><th>Direksiyon</th><td><kbd>←</kbd> <kbd>→</kbd> veya <kbd>A</kbd> <kbd>D</kbd></td></tr><tr><th>El freni</th><td><kbd>Boşluk</kbd></td></tr><tr><th>Vites (manuel)</th><td><kbd>E</kbd> yukarı, <kbd>Q</kbd> aşağı</td></tr><tr><th>Kamera / Arkaya bak</th><td><kbd>C</kbd> / <kbd>B</kbd></td></tr><tr><th>Piste dön / Duraklat</th><td><kbd>R</kbd> / <kbd>Esc</kbd></td></tr></table><h2>Telefon</h2><p class="note">Soldaki yatay sürgüyü sağa sola çekerek dönersin; bırakınca ortaya gelir. Sağda fren ve gaz var; parmağını kaldırmadan birinden diğerine geçebilirsin. Ayarlardan ok tuşlarını, telefonu eğerek sürmeyi veya otomatik gazı seçebilirsin. Ana ekrana eklersen tam ekran açılır.</p><p class="note">Gamepad takılıysa analog direksiyon, tetiklerle gaz ve fren otomatik çalışır.</p><h2>Araç modelleri</h2><p class="note">Daniel Zhabotinsky ve Khronos Group (CC BY 4.0), Unity Fan (CC0). <a href="assets/cars/LICENSES.md" target="_blank" rel="noopener">Kaynaklar ve lisanslar</a></p><h2>Pist ve çevre</h2><p class="note">Gökyüzü, ağaç, zemin ve cephe görselleri Poly Haven ve ambientCG kaynaklıdır (CC0). <a href="assets/env/LICENSES.md" target="_blank" rel="noopener">Kaynaklar ve lisanslar</a></p><h2>İpucu</h2><p class="note">Lastik göstergesi sarıya dönünce tutunma sınırındasın. Kırmızıda kayıyorsun: gazı veya direksiyonu azalt. Freni düz çizgide yap, dönerken bırak.</p>`); }

// ---- Oturumlar ----
let redo = null;
const goFull = () => { if (!coarse || document.fullscreenElement) return; try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')?.catch(() => {}), () => {}); } catch { /* iPhone Safari desteklemez */ } };
const showTouch = () => { touchCfg(); input.touchOn = coarse; $('#touch').hidden = !coarse; };
async function launch(opts, again) {
  goFull(); redo = again; ui.hidden = false; ui.innerHTML = `<div class="load"><b>${opts.track.name}</b><span>Pist hazırlanıyor</span></div>`; await new Promise((r) => setTimeout(r, 60));
  try { await Promise.all([loadScenery(opts.track.def.theme), ...opts.grid.map((g) => loadCar(g.car.id))]); } catch { ui.innerHTML = '<div class="load"><b>Pist yüklenemedi</b><span>Bağlantını kontrol edip sayfayı yenile</span></div>'; return; }
  if (session) { session.dispose(); session = null; }
  session = new Session({ renderer, post, audio, input, settings: save.set, onEnd: (r) => ended(opts, r), onReplayEnd: () => { audio.mute(true); ended(opts, opts.res, true); }, ...opts }); audio.mute(false);
  size(); input.clear(); input.active = true; ui.hidden = true; ui.innerHTML = ''; showTouch(); canvas.focus();
}
const NAMES = ['K. Aydın', 'S. Demir', 'E. Yıldız', 'M. Kaya', 'B. Arslan'];
const dress = (i, id) => ({ plate: ['06 KAY 61', '35 SDM 07', '16 EYZ 24', '61 MKY 53', '07 BAR 42'][i], rim: ['anka', 'alev', 'kasirga', 'keci'].includes(id) ? 0 : [1, 0, 2, 3, 0][i], rimC: [1, 0, 4, 0, 0][i], suit: [0x1d3f7a, 0xe6e6e2, 0x1d6b3e, 0xe0801c, 0x2a2c32][i], helmet: [0xf0b81c, 0xc8202c, 0xf2f2ee, 0x15171b, 0x1f6fd6][i] });
const rivalColor = (i) => PAINTS.filter((p) => p !== mine().color)[(i * 3 + 1) % (PAINTS.length - 1)];
/** Hedef PP'ye en yakın araç+yükseltme birleşimleri */
function pool(target, n, okf = () => true, per = 2) {
  const all = []; for (const c of CARS) for (let l = 0; l <= 3; l++) { const s = buildSpec(c, { engine: l, tyre: l, weight: l, susp: l }), p = pp(s); if (okf(c, p)) all.push({ id: c.id, l, d: Math.abs(p - target) }); }
  all.sort((a, b) => a.d - b.d); const out = [], seen = {}; for (let k = per; out.length < n && k < 9; k++) for (const a of all) { if (out.length < n && (seen[a.id] || 0) < k && !out.includes(a)) { seen[a.id] = (seen[a.id] || 0) + 1; out.push(a); } }
  return out.map(({ id, l }) => ({ id, l }));
}
const rival = ({ id, l }, i, skill) => { const car = carById(id); return { car, spec: buildSpec(car, { engine: l, tyre: l, weight: l, susp: l }), color: rivalColor(i), name: NAMES[i], look: dress(i, id), skill }; };
const spread = ([a, b], i, n) => b - (b - a) * i / Math.max(1, n - 1);
const meEntry = () => ({ car: myCar(), spec: mySpec(), color: mine().color, look: lookOf(save.car), name: 'Sen', player: true });
function startRace() {
  const D = DIFF[save.last.diff], tid = trackId(), drag = kind === 'drag', n = drag ? 1 : 5, g = pool(pp(mySpec()) + D.pp, n).map((r, i) => rival(r, i, drag ? 1 : spread(D.s, i, n))); g.splice(drag ? 0 : 4, 0, meEntry());
  launch({ track: getTrack(tid), cond: condOf(tid, save.last.cond), mode: 'race', kind, laps: lapsFor() || 99, grid: g, own: true, prize: prizeFor }, startRace);
}
function pickRivals(c) { const my = pp(mySpec()), t = c.pp ? (c.pp + my) / 2 : my; return pool(t, 5, (car, p) => (c.field ? c.field.includes(car.id) : c.ok(car, p)) && c.ok(car, p)); }
function startCupRace() {
  const u = save.cup, c = CUPS.find((q) => q.id === u.id); if (!save.owned[u.car]) { save.cup = null; store(); cups(); return; } save.car = u.car; const [t, laps, cond] = c.races[u.i];
  const g = u.riv.map((r, i) => rival(r, i, spread(c.skill, i, 5))); g.splice(Math.min(5, 5 - u.i), 0, meEntry()); launch({ track: getTrack(t), cond, mode: 'race', kind: 'std', laps, grid: g, own: true, cup: c }, startCupRace);
}
function startMission(m) {
  const n = m.foes.length, g = m.foes.map((id, i) => rival({ id, l: 0 }, i, m.skill - .02 * i)); const c = carById(m.car); g.push({ car: c, spec: buildSpec(c), color: c.color, look: { plate: save.plate }, name: 'Sen', player: true });
  launch({ track: getTrack(m.track), cond: m.cond, mode: 'race', kind: 'chase', laps: m.laps, lead: m.lead, gap: m.gap, grid: g, mission: m }, () => startMission(m));
}
function startDrift(q) { launch({ track: getTrack(q.track), cond: q.cond, mode: 'drift', grid: [meEntry()], own: true, dq: q, goals: [['Altın', q.gold], ['Gümüş', q.gold * .6], ['Bronz', q.gold * .3]] }, () => startDrift(q)); }
function startTrial() { const id = trackId(), cond = condOf(id, save.last.cond), k = bestKey(id, mid(), cond); launch({ track: getTrack(id), cond, mode: 'trial', grid: [meEntry()], own: true, ghost: save.ghosts[k] || null, onLap: (l, g) => { if (g) { save.ghosts[k] = g; save.best[k] = g.t; store(); } } }, startTrial); }
function startLicense(l) { const track = getTrack(l.track), c = carById(l.car), t = targets(l, track); launch({ track, mode: 'license', lic: { ...l, t }, grid: [{ car: c, spec: buildSpec(c), color: c.color, name: 'Sen', player: true }] }, () => startLicense(l)); }
/** Etkinlik bitti: gün ilerler, kullanılan araç kilometre yapar */
function endDay(opts) { save.day++; if (opts.own && session) addWear(mine().c, Math.max(0, session.me.prog - (session.sp0 ?? 0)) / 1000, opts.kind === 'endur' ? 1.4 : 1); }

function overlay(html) { ui.hidden = false; $('#touch').hidden = true; input.active = false; ui.innerHTML = `<div class="over"><section class="panel">${html}</section></div>`; ui.querySelector('button')?.focus(); }
const quit = (to) => { if (session) { session.dispose(); session = null; } audio.mute(false); renderer.toneMappingExposure = 1; post.cut(); size(); go[to](); };
function ended(opts, r, again = false) {
  opts.res = r; let head = '', body = '', next = ''; const to = opts.mode === 'license' ? 'license' : opts.mission ? 'miss' : opts.cup ? 'cups' : opts.mode === 'drift' ? 'drift' : 'single';
  if (!again) endDay(opts);
  if (opts.mode === 'race') {
    const k = bestKey(opts.track.id, mid(), opts.cond); if (!again) { r.rows = session.world.order().map((e) => ({ n: e.name, c: e.car.name, t: e.finished ? e.finishTime : null, out: e.out, me: e.player, trap: e.trap })); if (opts.own && r.best < (save.best[k] || Infinity)) save.best[k] = r.best; if (r.pos === 1) save.wins++; }
    if (opts.cup) {
      const u = save.cup, c = opts.cup; if (!again) { r.prize = Math.round(c.prize * SHARE[r.pos - 1] / 100) * 100; save.credits += r.prize; session.world.order().forEach((e, i) => { u.pts[e.player ? 5 : NAMES.indexOf(e.name)] += POINTS[i]; }); r.pts = [...u.pts]; r.no = u.i + 1; u.i++; r.last = u.i >= c.races.length;
        if (r.last) { r.rank = 1 + u.pts.filter((q, i) => i < 5 && q > u.pts[5]).length; if (r.rank <= 3) { const old = save.cups[c.id]; r.bonus = Math.round(c.bonus * [1, .5, .25][r.rank - 1] * (old && old <= r.rank ? .3 : 1) / 100) * 100; save.credits += r.bonus; if (r.rank === 1 && old !== 1 && c.prizeCar) { addCar(c.prizeCar); r.car = c.prizeCar; } save.cups[c.id] = Math.min(old || 9, r.rank); } save.cup = null; } store(); }
      const T = r.pts.map((p, i) => ({ p, n: i < 5 ? NAMES[i] : 'Sen', me: i === 5 })).sort((a, b) => b.p - a.p || b.me - a.me); head = r.last ? (r.rank === 1 ? 'Şampiyon oldun' : `Şampiyonada ${r.rank}. oldun`) : `${r.pos}. sıra`;
      body = `<p class="note">${c.name}, ${r.no}. yarış / ${c.races.length}. Bu yarışta ${r.pos}. oldun, ödül <strong>${cr(r.prize)}</strong></p><table class="res">${T.map((q, i) => `<tr class="${q.me ? 'me' : ''}"><td>${i + 1}</td><td>${q.n}</td><td>${q.p} puan</td></tr>`).join('')}</table>${r.bonus ? `<p class="lead">Şampiyona ödülü <strong>${cr(r.bonus)}</strong>${r.car ? ` ve garajına bir <strong>${carById(r.car).name}</strong> geldi.` : ''}</p>` : ''}`; if (!r.last) next = '<button class="cta" data-next>Sonraki yarış</button>';
    } else if (opts.mission) {
      const m = opts.mission, win = r.pos === 1; if (!again) { r.prize = win ? (save.miss[m.id] ? Math.round(m.prize * .25 / 100) * 100 : m.prize) : 0; save.credits += r.prize; if (win) save.miss[m.id] = 1; store(); }
      head = win ? 'Görev tamam' : 'Görev başarısız'; body = `<p class="lead">${win ? `Hepsini geçtin: ${fmt(r.time)}` : `Önünde ${r.pos - 1} araç kaldı.`}</p>${r.prize ? `<p class="note">Ödül <strong>${cr(r.prize)}</strong></p>` : ''}`;
    } else {
      if (!again) { r.prize = opts.kind === 'drag' ? (r.pos === 1 ? opts.prize(0) : Math.round(opts.prize(0) * .2 / 100) * 100) : opts.prize(r.pos - 1); save.credits += r.prize; store(); }
      head = r.pos === 1 ? 'Birinci oldun' : `${r.pos}. sıra`; const drag = opts.kind === 'drag', elim = opts.kind === 'elim';
      body = `<table class="res">${r.rows.map((q, i) => `<tr class="${q.me ? 'me' : ''}"><td>${i + 1}</td><td>${q.n}</td><td>${q.c}</td><td>${q.t ? (drag ? `${q.t.toFixed(3)} sn · ${Math.round(q.trap)} km/s` : fmt(q.t)) : elim ? (q.out ? 'elendi' : i ? 'pistte' : 'kazandı') : 'yolda'}</td></tr>`).join('')}</table><p class="note">${drag || !Number.isFinite(r.best) ? '' : `En iyi tur ${fmt(r.best)}. `}Ödül <strong>${cr(r.prize)}</strong></p>`;
    }
  } else if (opts.mode === 'drift') {
    const q = opts.dq, m = driftMedal(r.score, q), old = save.drift[q.id]; if (!again) { const val = (x) => (x === undefined || x < 0 ? 0 : [1, .6, .35][x]); r.prize = Math.round(q.gold * .5 * Math.max(.05, val(m) - val(old?.m)) / 100) * 100; save.credits += r.prize; save.drift[q.id] = { m: m < 0 ? old?.m ?? -1 : old && old.m >= 0 ? Math.min(old.m, m) : m, s: Math.max(old?.s || 0, r.score) }; store(); }
    head = m < 0 ? 'Puan yetmedi' : `${MEDALS[m]} madalya`; body = `<p class="lead">${nf.format(r.score)} puan. En uzun zincir ${nf.format(r.chain)}.</p><p class="note">Altın ${nf.format(q.gold)} · Gümüş ${nf.format(q.gold * .6)} · Bronz ${nf.format(q.gold * .3)}<br>Ödül <strong>${cr(r.prize)}</strong></p>`;
  } else {
    const l = opts.lic, m = r.fail ? -1 : medalFor(r.time, l.t), old = save.lic[l.id];
    if (!again) { r.prize = 0; if (m >= 0 && (!old || old.m < 0 || m < old.m)) { const val = (q) => (q < 0 || q === undefined ? 0 : [1, .6, .35][q]); r.prize = Math.round(l.prize * (val(m) - val(old?.m)) / 100) * 100; save.credits += r.prize; } if (!r.fail) save.lic[l.id] = { m: old && old.m >= 0 ? (m < 0 ? old.m : Math.min(old.m, m)) : m, t: Math.min(old?.t || Infinity, r.time) }; store(); }
    head = r.fail ? 'Test başarısız' : m < 0 ? 'Süre yetmedi' : `${MEDALS[m]} madalya`; body = `<p class="lead">${r.fail || fmt(r.time)}</p><p class="note">Altın ${fmt(l.t[0])} · Gümüş ${fmt(l.t[1])} · Bronz ${fmt(l.t[2])}${r.prize ? `<br>Ödül <strong>${cr(r.prize)}</strong>` : ''}</p>`;
  }
  overlay(`<h1>${head}</h1>${body}<div class="acts">${next}<button ${next ? '' : 'class="cta"'} data-out="${to}">${next ? 'Menüye dön' : 'Devam'}</button><button data-rep>Tekrarı izle</button>${opts.cup ? '' : '<button data-again>Yeniden dene</button>'}</div>`); on('[data-next]', startCupRace); on('[data-out]', (d) => quit(d.out)); on('[data-again]', () => redo());
  on('[data-rep]', () => { ui.hidden = true; ui.innerHTML = ''; input.clear(); input.active = true; audio.mute(false); session.startReplay(); });
}
function pause() {
  if (!session || session.paused || session.phase === 'done' || session.phase === 'replay') return; session.paused = true; audio.mute(true);
  overlay(`<h1>Duraklatıldı</h1><div class="acts"><button class="cta" data-res>Devam et</button><button data-again>Baştan başla</button>${session.mode === 'trial' && session.frames.length > 60 ? '<button data-rep>Tekrarı izle</button>' : ''}<button data-out>Çık</button></div>`);
  on('[data-res]', resume); on('[data-again]', () => redo()); on('[data-out]', () => quit(session.mode === 'race' ? (session.mission ? 'miss' : session.cup ? 'cups' : 'single') : session.mode)); on('[data-rep]', () => { ui.hidden = true; ui.innerHTML = ''; input.clear(); input.active = true; audio.mute(false); const s = session; s.onReplayEnd = () => quit('trial'); s.startReplay(); });
}
function resume() { if (!session) return; ui.hidden = true; ui.innerHTML = ''; session.paused = false; audio.mute(false); input.clear(); input.active = true; showTouch(); canvas.focus(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---- Döngü ----
// Kare hızı düşükse çözünürlüğü kademeli azalt
let slow = 0, scale = 1;
function adapt(dt) { if (dt > .022) slow += dt; else slow = Math.max(0, slow - dt * 1.5); if (slow > 2) { slow = 0; if (scale > .74) { scale *= .86; size(); } else if (cap > 1 && fxq() > 1) { cap = fxq() - 1; scale = .86; size(); } else if (scale > .55) { scale *= .86; size(); } } }
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; input.poll(); post.setup(fxq());
  if (session) { if (session.phase !== 'replay' && input.hit('pause')) { if (session.paused) resume(); else pause(); } session?.update(dt); if (session && !session.paused && session.t > 1 && dt < .099 && !document.hidden) adapt(dt); }
  else { if (input.hit('pause') && back) go[back](); if (drag === null) spin += dt * .14; studio.turn.rotation.y = spin; const n = sCam.aspect < 1; sCam.position.set(0, 1.75, n ? Math.max(13.5, 8.3 / sCam.aspect) : 9.6); sCam.lookAt(0, .55, 0); post.render(studio.scene, sCam, { dt, exposure: 1, bloom: .05, th: 1.6, vig: .16, sat: 1.04 }); }
}
touchCfg(); size(); home(); requestAnimationFrame(frame);
window.apex = { get session() { return session; }, get save() { return save; }, tick(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) session?.update(dt); }, ff(sec) { const s = session; for (let i = 0; i < sec * 240 && s.phase === 'run'; i++) { s.world.step(); if (s.mode === 'trial') s.record(); s.rules(); } s.world.hits.length = 0; }, startRace, startTrial, startLicense, startMission, startDrift, startCupRace, set kind(k) { kind = k; }, go, renderer, post, LICENSES, MISSIONS, DRIFTS, get perf() { return { scale, cap, q: fxq() }; } };
