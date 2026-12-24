// Araç kataloğu. Tüm markalar ve modeller hayalidir.
// drag/cl: 0.5*rho*Cd*A (N / (m/s)^2). body: carmodel.js için gövde ölçüleri.
const base = { hcg: 0.5, tw: 1.5, R: 0.32, shiftTime: 0.28, clF: 0, clR: 0, roll: 0.56 };

export const CARS = [
  { id: 'marti', name: 'Martı 1.6', maker: 'Marmara', price: 0, hp: 128, mass: 1060, drive: 'FF', shape: 'na', redline: 7000, gears: 5, v1: 52, vtop: 205,
    L: 2.48, fw: 0.61, len: 3.95, wid: 1.70, mu: 1.0, drag: 0.40, cyl: 4, body: 'hatch', color: 0xf2c230, desc: 'Hafif, neşeli, affedici. Herkesin ilk arabası.' },
  { id: 'poyraz', name: 'Poyraz RS', maker: 'Marmara', price: 18000, hp: 225, mass: 1230, drive: 'FF', shape: 'turbo', redline: 7000, gears: 6, v1: 55, vtop: 250,
    L: 2.58, fw: 0.62, len: 4.15, wid: 1.80, mu: 1.05, drag: 0.42, cyl: 4, body: 'hatch', wing: 1, color: 0x1f6fd6, desc: 'Turbo beslemeli yaramaz hatchback.' },
  { id: 'kuzgun', name: 'Kuzgun Coupe', maker: 'Toros', price: 27000, hp: 255, mass: 1270, drive: 'FR', shape: 'na', redline: 8200, gears: 6, v1: 58, vtop: 255,
    L: 2.55, fw: 0.52, len: 4.25, wid: 1.78, mu: 1.06, drag: 0.37, cyl: 4, body: 'coupe', color: 0xd4d8dc, desc: 'Dengeli şasi, çığlık atan atmosferik motor.' },
  { id: 'bora', name: 'Bora R4', maker: 'Erciyes', price: 42000, hp: 330, mass: 1420, drive: 'AWD', shape: 'turbo', redline: 7500, gears: 6, v1: 58, vtop: 262,
    L: 2.62, fw: 0.58, len: 4.50, wid: 1.81, mu: 1.08, drag: 0.42, clF: 0.1, clR: 0.25, cyl: 4, body: 'sedan', wing: 2, color: 0xe8ecf2, desc: 'Ralli kökenli, dört çeker viraj canavarı.' },
  { id: 'atmaca', name: 'Atmaca GT', maker: 'Toros', price: 68000, hp: 430, mass: 1480, drive: 'FR', shape: 'turbo', redline: 7600, gears: 6, v1: 66, vtop: 295,
    L: 2.68, fw: 0.53, len: 4.50, wid: 1.88, mu: 1.12, drag: 0.40, clF: 0.1, clR: 0.25, cyl: 6, body: 'gt', color: 0xb3122a, desc: 'Uzun burunlu, çift turbolu grand tourer.' },
  { id: 'yildirim', name: 'Yıldırım V8', maker: 'Bozkır', price: 74000, hp: 490, mass: 1640, drive: 'FR', shape: 'v8', redline: 6800, gears: 6, v1: 70, vtop: 290,
    L: 2.75, fw: 0.55, len: 4.75, wid: 1.92, mu: 1.07, drag: 0.46, cyl: 8, body: 'muscle', color: 0x1d7a45, desc: 'Kaba kuvvet. Gaza saygı göster.' },
  { id: 'simsek', name: 'Şimşek MR', maker: 'Ege', price: 135000, hp: 570, mass: 1390, drive: 'MR', shape: 'na', redline: 8800, gears: 7, v1: 74, vtop: 328,
    L: 2.65, fw: 0.42, len: 4.52, wid: 1.96, mu: 1.17, drag: 0.40, clF: 0.3, clR: 0.55, hcg: 0.44, R: 0.34, shiftTime: 0.1, roll: 0.62, cyl: 10, body: 'super', color: 0xff6a13, desc: 'Ortadan motorlu süper otomobil.' },
  { id: 'anka', name: 'Anka LM', maker: 'Ege', price: 290000, hp: 650, mass: 1010, drive: 'MR', shape: 'race', redline: 9000, gears: 6, v1: 88, vtop: 325,
    L: 2.80, fw: 0.45, len: 4.70, wid: 2.00, mu: 1.36, drag: 0.55, clF: 1.0, clR: 1.45, hcg: 0.36, R: 0.34, shiftTime: 0.06, roll: 0.6, cyl: 8, body: 'race', wing: 3, color: 0x101a3a, desc: 'Dayanıklılık yarışları için doğdu. Yere basma kuvveti devasa.' },
].map((c) => ({ ...base, ...c }));

export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

export const UPGRADES = [
  { key: 'engine', name: 'Motor', steps: ['Standart', 'Kademe 1', 'Kademe 2', 'Kademe 3'], cost: 0.16, base: 3500, desc: '+%11 güç' },
  { key: 'tyre', name: 'Lastik', steps: ['Yol', 'Spor', 'Yarış', 'Süper yumuşak'], cost: 0.08, base: 2500, desc: '+%7,5 tutunma' },
  { key: 'weight', name: 'Hafifletme', steps: ['Standart', 'Kademe 1', 'Kademe 2', 'Kademe 3'], cost: 0.1, base: 3000, desc: '-%5 ağırlık' },
  { key: 'susp', name: 'Süspansiyon', steps: ['Standart', 'Spor', 'Yarış', 'Tam ayarlı'], cost: 0.06, base: 2000, desc: 'Alçak merkez, az yalpa' },
];
export const upgradeCost = (car, u, level) => Math.round((u.base + car.price * u.cost) * (level + 1) / 100) * 100;

export const SETUP = [
  { key: 'final', name: 'Son dişli', lo: 'Son hız', hi: 'Hızlanma' },
  { key: 'bias', name: 'Fren dengesi', lo: 'Arka', hi: 'Ön' },
  { key: 'roll', name: 'Viraj karakteri', lo: 'Savrulan', hi: 'Kafadan kayan' },
  { key: 'lsd', name: 'LSD kilidi', lo: 'Açık', hi: 'Kilitli' },
];
export const PAINTS = [0xf2c230, 0xff6a13, 0xb3122a, 0x7a1fa2, 0x1f6fd6, 0x101a3a, 0x12a5a0, 0x1d7a45, 0xe8ecf2, 0x8b9299, 0x17191c];
