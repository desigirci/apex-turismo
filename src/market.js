// İkinci el pazarı, araç durumu, bakım ve satış değeri. DOM'dan bağımsızdır.
import { CARS, carById, PAINTS, UPGRADES, upgradeCost } from './cars.js';
import { clamp } from './physics.js';

export const LOT_DAYS = 4, LOT_SIZE = 12;
const rng = (s) => { s = (s * 2654435761 >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const NOTES = [['Tek elden, garaj arabası.', 0], ['Bakım defteri eksiksiz.', 0], ['Öğretmenden, hafta sonu kullanılmış.', 0], ['Boyası orijinal.', 0], ['Motor yağ yakıyor.', 1], ['Ön takımdan ses geliyor.', 2], ['Taksi çıkması değildir, soranlara duyurulur.', 1], ['Pazarlık arabanın başında.', 0], ['Pist günü görmüş.', 2], ['Uzun süre yatmış, yağı değişmeli.', 3]];

/** Araç durumu: km; eng/body 0-1 yıpranma, oil 0-1 kirli yağ, dirt 0-1 kir */
export const freshCond = () => ({ km: 0, eng: 0, body: 0, oil: 0, dirt: 0 });
/** Alım değeri: durum ve kilometreye göre */
export const usedFactor = (c) => clamp(.86 - .42 * (1 - Math.exp(-c.km / 120000)) - .13 * c.eng - .09 * c.body, .2, .86);
export function sellValue(o, id) {
  const car = carById(id), c = o.c || freshCond(); let up = 0; for (const u of UPGRADES) for (let l = 0; l < (o.up?.[u.key] || 0); l++) up += upgradeCost(car, u, l);
  return Math.round((car.price * usedFactor(c) * .82 + up * .35) / 50) * 50;
}
/** Verilen güne ait ilanlar; aynı gün aralığında hep aynı liste çıkar. */
export function usedLot(day) {
  const week = Math.floor(day / LOT_DAYS), R = rng(week * 7919 + 17), pool = CARS.filter((c) => c.sale === 'used' || (c.sale === 'new' && c.price < 150000)), leg = CARS.filter((c) => c.sale === 'legend'), out = [], cnt = {};
  let guard = 0; while (out.length < LOT_SIZE && guard++ < 400) {
    const legend = out.length === 0 && week % 3 === 1, c = legend ? leg[Math.floor(week / 3) % leg.length] : pool[Math.floor(R() * pool.length)];
    if ((cnt[c.id] || 0) >= (c.sale === 'used' ? 2 : 1) || (!legend && c.sale === 'new' && out.filter((q) => carById(q.id).sale === 'new').length > 3)) continue; cnt[c.id] = (cnt[c.id] || 0) + 1;
    const age = Math.max(1, 2026 - c.year), low = R() < .18, km = Math.round((low ? 4000 + R() * 22000 : age * (1800 + R() * 5200) + R() * 30000) * (legend ? .12 : 1) / 100) * 100, note = NOTES[Math.floor(R() * NOTES.length)];
    const w = clamp(km / 260000, 0, 1), cond = { km, eng: clamp(w * (.5 + R() * .7) + (note[1] === 1 ? .22 : 0), 0, .85), body: clamp(w * (.5 + R() * .7) + (note[1] === 2 ? .25 : 0), 0, .85), oil: note[1] === 3 ? .95 : clamp(.15 + R() * .7, 0, 1), dirt: R() * .55 };
    out.push({ k: `${week}-${out.length}`, id: c.id, c: cond, color: R() < .45 ? c.color : PAINTS[Math.floor(R() * PAINTS.length)], price: Math.max(1200, Math.round(c.price * usedFactor(cond) * (.92 + R() * .2) / 50) * 50), note: note[0], legend });
  }
  return out.sort((a, b) => a.price - b.price);
}
export const SERVICES = [
  { key: 'wash', name: 'Yıkama', field: 'dirt', cost: () => 50, desc: 'Boya yeniden parlar' },
  { key: 'oil', name: 'Yağ değişimi', field: 'oil', cost: () => 250, desc: 'Kaybolan güç geri gelir' },
  { key: 'engine', name: 'Motor yenileme', field: 'eng', cost: (car, c) => Math.round((600 + car.price * .16) * (.25 + c.eng) / 50) * 50, desc: 'Aşınmış motoru sıfırlar' },
  { key: 'body', name: 'Şasi yenileme', field: 'body', cost: (car, c) => Math.round((500 + car.price * .12) * (.25 + c.body) / 50) * 50, desc: 'Yol tutuşu toparlar' },
];
/** Yarış sonrası kullanım */
export function addWear(c, km, hard = 1) { c.km += km; c.oil = clamp(c.oil + km / 160 * hard, 0, 1); c.eng = clamp(c.eng + km / 9000 * hard, 0, 1); c.body = clamp(c.body + km / 11000 * hard, 0, 1); c.dirt = clamp(c.dirt + .03 + km / 90, 0, 1); }
export const condText = (c) => { const q = 1 - (c.eng * .55 + c.body * .45); return q > .92 ? 'Çok iyi' : q > .78 ? 'İyi' : q > .6 ? 'Orta' : q > .4 ? 'Yorgun' : 'Yıpranmış'; };
