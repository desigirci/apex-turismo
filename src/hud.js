// Sürüş göstergeleri.
import { clamp } from './physics.js';
export const fmt = (t) => { if (!Number.isFinite(t)) return '-:--.---'; const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
const $ = (s, r = document) => r.querySelector(s);

export function drawMap(ctx, track, w, h, pad = 10, lw = 5) {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < track.n; i++) { a = Math.min(a, track.X[i]); b = Math.max(b, track.X[i]); c = Math.min(c, track.Z[i]); d = Math.max(d, track.Z[i]); }
  const k = Math.min((w - 2 * pad) / (b - a), (h - 2 * pad) / (d - c)), ox = (w - (b - a) * k) / 2, oy = (h - (d - c) * k) / 2, P = (x, z) => [ox + (b - x) * k, oy + (d - z) * k];
  ctx.clearRect(0, 0, w, h); ctx.lineJoin = 'round'; ctx.beginPath(); for (let i = 0; i < track.n; i += 2) ctx[i ? 'lineTo' : 'moveTo'](...P(track.X[i], track.Z[i])); ctx.closePath();
  return { P, stroke(col, l = lw) { ctx.strokeStyle = col; ctx.lineWidth = l; ctx.stroke(); } };
}

export class Hud {
  constructor(s) {
    const el = this.el = $('#hud'); el.hidden = false; el.dataset.mode = s.mode;
    el.innerHTML = `<div class="tl"><div class="pos" id="hPos"></div><div class="sub" id="hLap"></div><div class="sub big" id="hInfo"></div><ol id="hList"></ol></div>
      <div class="tr"><dl><dt>${s.mode === 'license' || s.mode === 'drift' ? 'Süre' : 'Tur'}</dt><dd id="hCur">0:00.000</dd>${s.mode === 'license' || s.mode === 'drift' ? '' : '<dt>Son</dt><dd id="hLast">-:--.---</dd><dt>En iyi</dt><dd id="hBest">-:--.---</dd>'}</dl><p id="hNote"></p></div>
      <canvas id="hMap" width="340" height="340"></canvas><canvas id="hTach" width="560" height="560"></canvas><div class="count" id="hCount" role="status"></div><div class="toast" id="hToast" role="status"></div><div class="wrong" id="hWrong" hidden>TERS YÖN</div><div class="rep" id="hRep" hidden>TEKRAR <small>Enter: çık · B: ağır çekim</small></div>`;
    this.map = $('#hMap').getContext('2d'); this.tach = $('#hTach').getContext('2d'); this.base = document.createElement('canvas'); this.base.width = this.base.height = 340;
    const c = this.base.getContext('2d'), m = drawMap(c, s.track, 340, 340, 18); m.stroke('rgba(10,14,18,.55)', 13); m.stroke('#fff', 6); this.P = m.P; const [x, y] = this.P(s.track.X[0], s.track.Z[0]); c.fillStyle = '#d8232a'; c.fillRect(x - 9, y - 3, 18, 6);
    this.n = 0; this.tt = 0; this.ct = 0;
  }
  count(t, d = 0) { const e = $('#hCount'); e.textContent = t; e.classList.toggle('go', !!d); this.ct = d ? 2.6 : 99; }
  toast(t, d = 1.6) { $('#hToast').textContent = t; this.tt = d; $('#hToast').classList.add('on'); }
  setReplay(on) { this.el.classList.toggle('replay', on); $('#hRep').hidden = !on; if (on) $('#hCount').textContent = ''; }
  update(s, dt) {
    if (this.tt > 0 && (this.tt -= dt) <= 0) $('#hToast').classList.remove('on'); if (this.ct > 0 && this.ct < 90 && (this.ct -= dt) <= 0) $('#hCount').textContent = '';
    this.el.classList.toggle('intro', s.phase === 'intro' && s.mode === 'race'); this.el.classList.toggle('done', s.phase === 'done');
    const me = s.me, v = me.veh, w = s.world, p = s.poses[s.meI]; this.drawTach(v, p); if (this.n++ % 3) return;
    const c = this.map; c.clearRect(0, 0, 340, 340); c.drawImage(this.base, 0, 0); const dot = (x, z, col, r) => { const q = this.P(x, z); c.beginPath(); c.arc(...q, r, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#10151a'; c.stroke(); };
    if (s.gm?.root.visible) dot(s.gp.x, s.gp.z, '#9fd8ff', 7); for (const e of w.cars) if (e !== me && !e.out) dot(e.veh.x, e.veh.z, '#f5b301', 7); dot(v.x, v.z, '#ff2d33', 9);
    const cur = w.time - (s.mode === 'license' ? 0 : me.lapStart); $('#hCur').textContent = s.mode === 'drift' || s.kind === 'drag' ? fmt(s.phase === 'done' && s.result?.time ? s.result.time : w.time) : me.maxLap < 0 && s.mode === 'trial' ? '0:00.000' : fmt(s.phase === 'done' && s.result?.time && s.mode === 'license' ? s.result.time : Math.max(0, cur)); $('#hCur').classList.toggle('bad', me.lapDirty && s.mode === 'trial');
    if (s.mode !== 'license' && s.mode !== 'drift') { $('#hLast').textContent = fmt(me.laps.at(-1)?.t); $('#hBest').textContent = fmt(s.mode === 'trial' ? s.ghost?.t : me.best); }
    if (s.mode === 'race') {
      const o = w.order().filter((e) => !e.out), i = o.indexOf(me), K = s.kind; $('#hPos').innerHTML = `${i + 1}<small>/${o.length}</small>`; $('#hLap').textContent = K === 'elim' ? `Tur ${Math.max(1, me.maxLap + 1)}` : K === 'drag' ? `${Math.max(0, Math.round(402 - (me.prog - s.dragS)))} m` : `Tur ${clamp(me.maxLap + 1, 1, s.laps)} / ${s.laps}`;
      const I = $('#hInfo'); if (K === 'elim' && s.phase === 'run') { const q = Math.max(0, (s.next ?? 32) - w.time); I.textContent = `Eleme ${Math.ceil(q)} sn`; I.classList.toggle('bad', q < 8 && i === o.length - 1); } else if (K === 'endur') { I.textContent = `Lastik %${Math.round(100 - me.wear * 100)}`; I.classList.toggle('bad', me.wear > .7); } else if (K === 'chase') I.textContent = i ? `Önünde ${i} araç` : 'Lidersin, koru';
      $('#hList').innerHTML = o.map((e) => { const d = (e.prog - me.prog) / Math.max(12, (e.veh.speed + v.speed) / 2); return `<li class="${e === me ? 'me' : ''}"><span>${e.name}</span><b>${e === me ? '' : (d > 0 ? '+' : '−') + Math.min(99, Math.abs(d)).toFixed(1)}</b></li>`; }).join('');
    } else if (s.mode === 'trial') { $('#hPos').textContent = 'Zamana Karşı'; $('#hLap').textContent = me.maxLap < 0 ? 'Isınma: çizgiyi geçince süre başlar' : `Tur ${me.maxLap + 1}`; }
    else if (s.mode === 'drift') { const D = s.dr; $('#hPos').textContent = Math.round(D.total).toLocaleString('tr-TR'); $('#hLap').textContent = `Bitişe ${Math.max(0, Math.round(s.track.length - me.prog))} m`; $('#hInfo').textContent = D.chain > 5 ? `+${Math.round(D.chain)}  ×${(D.mult || 1).toFixed(1).replace('.', ',')}  ${Math.round(D.a * 57.3)}°` : ''; $('#hNote').innerHTML = s.goals.map(([n, v]) => `${n} ${v.toLocaleString('tr-TR')}`).join('<br>'); }
    else { const L = s.lic; $('#hPos').textContent = L.name; $('#hLap').textContent = L.type === 'stop' ? `Durma bölgesine ${Math.max(0, Math.round(L.zone[0] - (s.licD || 0)))} m` : `Bitişe ${Math.max(0, Math.round(L.to - L.from - (s.licD || 0)))} m`; $('#hNote').innerHTML = `Altın ${fmt(L.t[0])}<br>Gümüş ${fmt(L.t[1])}<br>Bronz ${fmt(L.t[2])}`; }
    const t = s.track, i = me.q.i; $('#hWrong').hidden = !(s.phase === 'run' && v.vx * t.TX[i] + v.vz * t.TZ[i] < -4);
  }
  drawTach(v, p) {
    const c = this.tach, S = 560, x = S / 2, y = S / 2, r = 236, s = v.spec, max = Math.ceil(s.redline / 1000 + .5), A = (k) => Math.PI * (.78 + 1.44 * k / max); c.clearRect(0, 0, S, S);
    c.beginPath(); c.arc(x, y, r + 18, 0, 7); c.fillStyle = 'rgba(12,16,20,.58)'; c.fill(); c.lineWidth = 12; c.strokeStyle = '#d8232a'; c.beginPath(); c.arc(x, y, r - 2, A(s.redline / 1000), A(max)); c.stroke();
    c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.font = '600 40px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k <= max * 2; k++) { const a = A(k / 2), big = k % 2 === 0, q = r - (big ? 26 : 14); c.lineWidth = big ? 5 : 2.5; c.beginPath(); c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); if (big) c.fillText(k / 2, x + Math.cos(a) * (r - 54), y + Math.sin(a) * (r - 54)); }
    const hot = v.rpm > s.redline * .94; c.fillStyle = hot ? '#ff3b30' : '#fff'; c.font = '700 116px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'; c.fillText(v.gear < 0 ? 'R' : v.gear || 'N', x, y - 78);
    c.fillStyle = '#fff'; c.font = '700 104px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'; c.fillText(Math.round(v.speed * 3.6), x, y + 96); c.font = '500 30px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'; c.fillText('km/s', x, y + 162);
    const a = A(clamp(v.rpm / 1000, 0, max)); c.lineCap = 'round'; c.lineWidth = 9; c.strokeStyle = '#ff5a36'; c.beginPath(); c.moveTo(x + Math.cos(a) * 128, y + Math.sin(a) * 128); c.lineTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6)); c.stroke(); c.lineCap = 'butt';
    // Pedallar ve lastik yükü
    const bar = (bx, k, col) => { c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(bx, y + 196, 84, 12); c.fillStyle = col; c.fillRect(bx, y + 196, 84 * k, 12); }; bar(x - 92, p.brake, '#ff3b30'); bar(x + 8, p.throttle, '#42d96b');
    for (let i = 0; i < 4; i++) { const q = v.slip[i], col = v.surf[i].type === 2 ? '#c69a4a' : q > 1.5 ? '#ff3b30' : q > .95 ? '#ffb020' : '#e9eef2', h = 20 + 16 * clamp(v.load[i], 0, 2); c.fillStyle = col; c.globalAlpha = .9; c.fillRect(x + (i % 2 ? 142 : -160), y + (i < 2 ? -20 : 40) - h / 2, 18, h); c.globalAlpha = 1; }
  }
  dispose() { this.el.hidden = true; this.el.className = ''; this.el.innerHTML = ''; }
}
