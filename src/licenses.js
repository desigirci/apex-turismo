// Lisans testleri. Hedef süreler yapay zekânın referans sürüşünden türetilir.
import { buildSpec, Vehicle } from './physics.js';
import { carById } from './cars.js';
import { referenceTime, DT } from './sim.js';

export const LICENSES = [
  { id: 'l1', name: 'Kalkış ve Duruş', track: 'sahil', car: 'marti', type: 'stop', from: 20, v0: 0, zone: [230, 250], prize: 2500, desc: 'Tam gaz kalk, 230-250 metre arasındaki bölgede tamamen dur.' },
  { id: 'l2', name: 'İlk Viraj', track: 'sahil', car: 'marti', from: 150, to: 620, v0: 30, prize: 3000, desc: 'Düzlük sonunda frenle, apekse gir, çıkışta gaza bas.' },
  { id: 'l3', name: 'Dağda Ritim', track: 'dag', car: 'kuzgun', from: 230, to: 900, v0: 30, prize: 5000, desc: 'Arkadan itişle tırmanışta ağırlık transferini yönet.' },
  { id: 'l4', name: 'Duvarların Arasında', track: 'gece', car: 'atmaca', from: 150, to: 900, v0: 35, prize: 8000, desc: '430 beygirle şehir içinde hassasiyet.' },
  { id: 'l5', name: 'Tam Tur: Sahil', track: 'sahil', car: 'bora', from: 0, to: 2340, v0: 35, prize: 12000, desc: 'Dört çekerle hatasız bir tam tur.' },
  { id: 'l6', name: 'Ustalık: Karlıdağ', track: 'dag', car: 'anka', from: 0, to: 3200, v0: 40, prize: 30000, desc: 'Yarış prototipiyle dağ geçidinde tam tur.' },
];
export const MEDALS = ['Altın', 'Gümüş', 'Bronz'];

function stopReference(spec, zone) {
  let best = NaN;
  for (let b = 60; b < zone[0]; b += 4) {
    const v = new Vehicle(spec); let t = 0; const c = { throttle: 1, brake: 0, steer: 0, hand: false };
    while (t < 40) { if (v.z > b) { c.throttle = 0; c.brake = 1; } v.step(DT, c); t += DT; if (c.brake && v.speed < .4) break; }
    if (v.z >= zone[0] && v.z <= zone[1] && !(t >= best)) best = t;
  }
  return best;
}
/** [altın, gümüş, bronz] saniye */
export function targets(l, track) {
  const s = buildSpec(carById(l.car)), r = l.type === 'stop' ? stopReference(s, l.zone) : referenceTime(track, s, l.from, l.to, l.v0, 1);
  return l.type === 'stop' ? [r * 1.05, r * 1.12, r * 1.25] : [r * 1.02, r * 1.08, r * 1.18];
}
export const medalFor = (t, T) => (t <= T[0] ? 0 : t <= T[1] ? 1 : t <= T[2] ? 2 : -1);
