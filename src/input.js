// Klavye, gamepad ve dokunmatik girdi.
import { clamp } from './physics.js';
const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brk', KeyS: 'brk', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand', KeyC: 'cam', KeyE: 'up', KeyQ: 'down', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', Enter: 'confirm', KeyB: 'back' };
const PAD = { 0: 'confirm', 1: 'hand', 2: 'down', 3: 'cam', 4: 'down', 5: 'up', 8: 'reset', 9: 'pause', 10: 'back' };

const hold = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* işaretçi çoktan kalkmış */ } };
export class Input {
  constructor() {
    this.k = {}; this.h = {}; this.pp = {}; this.steer = 0; this.gas = 0; this.brk = 0; this.active = false;
    addEventListener('keydown', (e) => { const m = MAP[e.code]; if (!m) return; if (this.active) e.preventDefault(); if (!e.repeat) { this.k[m] = 1; this.h[m] = 1; } });
    addEventListener('keyup', (e) => { const m = MAP[e.code]; if (m) this.k[m] = 0; }); addEventListener('blur', () => { this.k = {}; });
    this.touch = { mode: 'slide', auto: false, vib: true }; this.ts = null; this.tp = {}; this.tilt = 0; this.initTouch();
  }
  /** Dokunmatik: sol alanda kaydırmalı direksiyon veya ok tuşları, sağda parmak kaldırmadan geçilebilen pedallar */
  initTouch() {
    const T = document.querySelector('#touch'), zone = T.querySelector('.zone'), wheel = T.querySelector('.wheel'), ped = T.querySelector('.ped'); this.wheelEl = wheel; T.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const b of T.querySelectorAll('[data-k]')) { const s = (v) => (e) => { e.preventDefault(); this.k[b.dataset.k] = v; b.classList.toggle('on', !!v); if (v) this.h[b.dataset.k] = 1; }; b.addEventListener('pointerdown', s(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, s(0)); }
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); hold(zone, e); this.ts = { id: e.pointerId, x: e.clientX, v: 0 }; const r = zone.getBoundingClientRect(); wheel.style.left = `${e.clientX - r.left}px`; wheel.style.top = `${e.clientY - r.top}px`; wheel.classList.add('on'); });
    zone.addEventListener('pointermove', (e) => { const t = this.ts; if (!t || t.id !== e.pointerId) return; const R = Math.min(95, innerWidth * .13), d = e.clientX - t.x; if (Math.abs(d) > R * 1.15) t.x = e.clientX - Math.sign(d) * R * 1.15; t.v = clamp(d / R, -1, 1); });
    const end = (e) => { if (this.ts?.id === e.pointerId) { this.ts = null; wheel.classList.remove('on'); wheel.style.left = wheel.style.top = ''; } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, end);
    const which = (e) => { const r = ped.getBoundingClientRect(); return (e.clientX - r.left) / r.width < .46 ? 'brk' : 'gas'; }, sync = () => { const v = Object.values(this.tp); for (const k of ['brk', 'gas']) { const on = v.includes(k); this.k[k] = on ? 1 : 0; ped.querySelector(`[data-p=${k}]`).classList.toggle('on', on); } };
    ped.addEventListener('pointerdown', (e) => { e.preventDefault(); hold(ped, e); this.tp[e.pointerId] = which(e); sync(); }); ped.addEventListener('pointermove', (e) => { if (this.tp[e.pointerId]) { this.tp[e.pointerId] = which(e); sync(); } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) ped.addEventListener(n, (e) => { if (this.tp[e.pointerId]) { delete this.tp[e.pointerId]; sync(); } });
    addEventListener('deviceorientation', (e) => { if (e.beta === null) return; let b = e.beta; if (Math.abs(b) > 90) b = Math.sign(b) * 180 - b; const a = screen.orientation?.angle ?? window.orientation ?? 0; this.tilt = a === 90 ? b : a === 270 || a === -90 ? -b : e.gamma; });
  }
  /** Eğim algılayıcı izni (iOS) kullanıcı dokunuşu içinde istenmeli */
  async askTilt() { try { const D = window.DeviceOrientationEvent; if (D?.requestPermission) return (await D.requestPermission()) === 'granted'; return !!D; } catch { return false; } }
  rumble(ms) { if (this.touchOn && this.touch.vib && this.active) { try { navigator.vibrate?.(ms); } catch { /* desteklenmiyor */ } } }
  poll() { const g = [...(navigator.getGamepads?.() || [])].find((q) => q?.connected); this.pad = g; if (g) for (const i in PAD) { const d = g.buttons[i]?.pressed; if (d && !this.pp[i]) this.h[PAD[i]] = 1; this.pp[i] = d; } }
  hit(n) { const v = this.h[n]; this.h[n] = 0; return !!v; }
  down(n) { return !!this.k[n] || !!(this.pad && Object.keys(PAD).some((i) => PAD[i] === n && this.pad.buttons[i]?.pressed)); }
  clear() { this.h = {}; this.k = {}; this.tp = {}; this.ts = null; this.steer = this.gas = this.brk = 0; }
  read(dt, speed) {
    const T = this.touch; if (this.touchOn && T.auto && !this.k.brk) this.k.gas = 1; else if (this.touchOn && T.auto) this.k.gas = 0;
    // sol pozitif
    const want = (this.k.left ? 1 : 0) - (this.k.right ? 1 : 0), rate = want === 0 ? 6 : Math.sign(want) !== Math.sign(this.steer) && this.steer ? 8 : 3.4 - clamp(speed / 80, 0, 1) * 1.2;
    this.steer += clamp(want - this.steer, -rate * dt, rate * dt); this.gas += clamp((this.k.gas ? 1 : 0) - this.gas, -8 * dt, 5 * dt); this.brk += clamp((this.k.brk ? 1 : 0) - this.brk, -9 * dt, 5 * dt);
    if (this.touchOn && T.mode !== 'btn') { // analog: parmak veya eğim
      const q = T.mode === 'tilt' ? clamp((Math.abs(this.tilt) < 1.5 ? 0 : this.tilt) / 26, -1, 1) : this.ts?.v || 0, w = -Math.sign(q) * Math.pow(Math.abs(q), 1.35) * (1 - clamp(speed / 90, 0, 1) * .22); if (!this.k.left && !this.k.right) this.steer = (this.aSteer = (this.aSteer || 0) + clamp(w - (this.aSteer || 0), -9 * dt, 9 * dt)); this.wheelEl.style.setProperty('--r', `${(-this.steer * 100).toFixed(0)}deg`);
    }
    let steer = this.steer, throttle = this.gas, brake = this.brk, hand = !!this.k.hand; const g = this.pad;
    if (g) { const a = g.axes[0] || 0, q = Math.abs(a) < .08 ? 0 : (Math.abs(a) - .08) / .92; if (q) steer = -Math.sign(a) * Math.pow(q, 1.5); throttle = Math.max(throttle, g.buttons[7]?.value || 0); brake = Math.max(brake, g.buttons[6]?.value || 0); hand ||= !!g.buttons[1]?.pressed; }
    return { steer, throttle, brake, hand };
  }
}
