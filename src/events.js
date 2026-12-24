// Şampiyonalar, görevler ve drift etkinlikleri.
export const POINTS = [10, 7, 5, 3, 2, 1];
const era = (a, b) => (c) => c.year >= a && c.year <= b;
/** ok(car, pp): giriş şartı; field: rakip havuzu (yoksa aynı şart); prizeCar ilk şampiyonlukta verilir */
export const CUPS = [
  { id: 'pazar', name: 'Pazar Kupası', req: 'En çok 340 PP', ok: (c, pp) => pp <= 340, pp: 300, skill: [.72, .84], races: [['sahil', 2, 'day'], ['liman', 3, 'night'], ['bozkir', 2, 'dusk']], prize: 3000, bonus: 6000, prizeCar: 'meltem' },
  { id: 'klasik', name: 'Klasikler Turnuvası', req: '1981 ve öncesi araçlar', ok: era(0, 1981), field: ['bulbul', 'lodos', 'pasa', 'hisar', 'kirlangic', 'yildirim'], skill: [.82, .92], races: [['sahil-r', 2, 'dusk'], ['dag', 2, 'day'], ['bozkir-r', 3, 'day']], prize: 5000, bonus: 12000, prizeCar: 'imbat' },
  { id: 'on', name: 'Önden Çekiş Ligi', req: 'Önden çekişli (FF)', ok: (c) => c.drive === 'FF', skill: [.84, .94], races: [['liman-r', 4, 'night'], ['dag-r', 2, 'rain'], ['sahil', 3, 'day']], prize: 5000, bonus: 11000 },
  { id: 'marmara', name: 'Marmara Tek Marka', req: 'Yalnız Marmara marka', ok: (c) => c.maker === 'Marmara', skill: [.84, .94], races: [['sahil', 2, 'rain'], ['gece', 2, 'night'], ['liman', 4, 'rain']], prize: 5000, bonus: 10000 },
  { id: 'arka', name: 'Arkadan İtiş Kupası', req: 'Arkadan itişli, en çok 520 PP', ok: (c, pp) => (c.drive === 'FR' || c.drive === 'MR') && pp <= 520, pp: 420, skill: [.86, .95], races: [['dag', 2, 'dusk'], ['gece-r', 2, 'night'], ['bozkir', 3, 'day']], prize: 8000, bonus: 20000 },
  { id: 'yagmur', name: 'Yağmur Ustaları', req: 'En çok 600 PP, tüm yarışlar ıslak', ok: (c, pp) => pp <= 600, pp: 440, skill: [.86, .95], races: [['gece', 2, 'rain'], ['dag', 2, 'rain'], ['sahil-r', 3, 'rain']], prize: 9000, bonus: 24000, prizeCar: 'bora' },
  { id: 'gt', name: 'Anadolu GT Serisi', req: '450 ile 700 PP arası', ok: (c, pp) => pp >= 450 && pp <= 700, pp: 610, skill: [.9, .98], races: [['sahil', 3, 'day'], ['gece', 3, 'night'], ['bozkir-r', 3, 'dusk'], ['dag-r', 3, 'day']], prize: 16000, bonus: 50000, prizeCar: 'keci' },
  { id: 'dunya', name: 'Apex Dünya Şampiyonası', req: '700 PP ve üzeri', ok: (c, pp) => pp >= 700, pp: 880, skill: [.94, 1], races: [['bozkir', 4, 'day'], ['sahil', 4, 'dusk'], ['gece-r', 4, 'rain'], ['dag', 3, 'day'], ['liman', 6, 'night']], prize: 35000, bonus: 150000, prizeCar: 'kasirga' },
];
/** Sollama görevleri: hazır araçla, önden yola çıkan rakiplerin hepsini süre/tur bitmeden geç */
export const MISSIONS = [
  { id: 'm1', name: 'Pazar Trafiği', track: 'sahil', laps: 1, cond: 'day', car: 'poyraz', foes: ['bulbul', 'karinca', 'findik'], skill: .8, lead: 90, gap: 70, prize: 4000, desc: 'Bir turda üç küçük arabayı geç.' },
  { id: 'm2', name: 'Makam Konvoyu', track: 'bozkir', laps: 1, cond: 'dusk', car: 'kuzgun', foes: ['pasa', 'pasa', 'pasa', 'kirlangic'], skill: .85, lead: 140, gap: 55, prize: 6000, desc: 'Üç Paşa ve bir Kırlangıç. Tek tur.' },
  { id: 'm3', name: 'Islak Yokuş', track: 'dag', laps: 1, cond: 'rain', car: 'kervan', foes: ['katir', 'meltem', 'findik', 'marti'], skill: .76, lead: 75, gap: 45, prize: 8000, desc: 'Yağmurda dört çekerin tadını çıkar.' },
  { id: 'm4', name: 'Küçük Dev', track: 'liman', laps: 3, cond: 'night', car: 'bulbul', foes: ['katir', 'pasa', 'pasa', 'kervan'], skill: .78, lead: 120, gap: 60, prize: 9000, desc: '78 beygirle büyükleri dar sokakta avla.' },
  { id: 'm5', name: 'Çeliğin İntikamı', track: 'gece', laps: 2, cond: 'night', car: 'hisar', foes: ['poyraz', 'yunus', 'lodos', 'kuzgun', 'poyraz'], skill: .79, lead: 60, gap: 38, prize: 14000, desc: 'Hisar ile iki turda beş genç rakip.' },
  { id: 'm6', name: 'Fırtına Avı', track: 'sahil-r', laps: 2, cond: 'rain', car: 'keci', foes: ['atmaca', 'simsek', 'simsek', 'alev'], skill: .79, lead: 60, gap: 40, prize: 30000, desc: 'Islak zeminde hiper otomobilleri yakala.' },
];
export const DRIFTS = [
  { id: 'd1', name: 'Liman Gecesi', track: 'liman', cond: 'night', gold: 9000 },
  { id: 'd2', name: 'Sahilde Gün Batımı', track: 'sahil', cond: 'dusk', gold: 14000 },
  { id: 'd3', name: 'Islak Tepeler', track: 'gece', cond: 'rain', gold: 17000 },
  { id: 'd4', name: 'Dağ İnişi', track: 'dag-r', cond: 'day', gold: 20000 },
];
export const driftMedal = (s, d) => (s >= d.gold ? 0 : s >= d.gold * .6 ? 1 : s >= d.gold * .3 ? 2 : -1);
