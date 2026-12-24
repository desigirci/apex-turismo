// Klavye, gamepad ve dokunmatik girdi.
import { clamp } from './physics.js';
const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brk', KeyS: 'brk', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand', KeyC: 'cam', KeyE: 'up', KeyQ: 'down', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', Enter: 'confirm', KeyB: 'back' };
const PAD = { 0: 'confirm', 1: 'hand', 2: 'down', 3: 'cam', 4: 'down', 5: 'up', 8: 'reset', 9: 'pause', 10: 'back' };

export class Input {
  constructor() {
    this.k = {}; this.h = {}; this.pp = {}; this.steer = 0; this.gas = 0; this.brk = 0; this.active = false;
    addEventListener('keydown', (e) => { const m = MAP[e.code]; if (!m) return; if (this.active) e.preventDefault(); if (!e.repeat) { this.k[m] = 1; this.h[m] = 1; } });
    addEventListener('keyup', (e) => { const m = MAP[e.code]; if (m) this.k[m] = 0; }); addEventListener('blur', () => { this.k = {}; });
    for (const b of document.querySelectorAll('#touch [data-k]')) { const s = (v) => (e) => { e.preventDefault(); this.k[b.dataset.k] = v; if (v) this.h[b.dataset.k] = 1; }; b.addEventListener('pointerdown', s(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, s(0)); }
  }
  poll() { const g = [...(navigator.getGamepads?.() || [])].find((q) => q?.connected); this.pad = g; if (g) for (const i in PAD) { const d = g.buttons[i]?.pressed; if (d && !this.pp[i]) this.h[PAD[i]] = 1; this.pp[i] = d; } }
  hit(n) { const v = this.h[n]; this.h[n] = 0; return !!v; }
  down(n) { return !!this.k[n] || !!(this.pad && Object.keys(PAD).some((i) => PAD[i] === n && this.pad.buttons[i]?.pressed)); }
  clear() { this.h = {}; }
  read(dt, speed) {
    // sol pozitif
    const want = (this.k.left ? 1 : 0) - (this.k.right ? 1 : 0), rate = want === 0 ? 6 : Math.sign(want) !== Math.sign(this.steer) && this.steer ? 8 : 3.4 - clamp(speed / 80, 0, 1) * 1.2;
    this.steer += clamp(want - this.steer, -rate * dt, rate * dt); this.gas += clamp((this.k.gas ? 1 : 0) - this.gas, -8 * dt, 5 * dt); this.brk += clamp((this.k.brk ? 1 : 0) - this.brk, -9 * dt, 5 * dt);
    let steer = this.steer, throttle = this.gas, brake = this.brk, hand = !!this.k.hand; const g = this.pad;
    if (g) { const a = g.axes[0] || 0, q = Math.abs(a) < .08 ? 0 : (Math.abs(a) - .08) / .92; if (q) steer = -Math.sign(a) * Math.pow(q, 1.5); throttle = Math.max(throttle, g.buttons[7]?.value || 0); brake = Math.max(brake, g.buttons[6]?.value || 0); hand ||= !!g.buttons[1]?.pressed; }
    return { steer, throttle, brake, hand };
  }
}
