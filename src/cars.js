// Araç kataloğu. Tüm markalar ve modeller hayalidir.
// drag/cl: 0.5*rho*Cd*A (N / (m/s)^2). body: carmodel.js için gövde ölçüleri.
const base = { hcg: 0.5, tw: 1.5, R: 0.32, shiftTime: 0.28, clF: 0, clR: 0, roll: 0.56 };

export const CARS = [
  { id: 'marti', year: 2011, sale: 'new', name: 'Martı 1.6', maker: 'Marmara', price: 9500, hp: 128, mass: 1060, drive: 'FF', shape: 'na', redline: 7000, gears: 5, v1: 52, vtop: 205,
    L: 2.48, fw: 0.61, len: 3.95, wid: 1.70, mu: 1.0, drag: 0.40, cyl: 4, body: 'hatch', color: 0xf2c230, desc: 'Hafif, neşeli, affedici. Herkesin ilk arabası.' },
  { id: 'poyraz', year: 2007, sale: 'new', name: 'Poyraz RS', maker: 'Marmara', price: 18000, hp: 225, mass: 1230, drive: 'FF', shape: 'turbo', redline: 7000, gears: 6, v1: 55, vtop: 250,
    L: 2.58, fw: 0.62, len: 4.15, wid: 1.80, mu: 1.05, drag: 0.42, cyl: 4, body: 'hatch', wing: 1, color: 0x1f6fd6, desc: 'Turbo beslemeli yaramaz hatchback.' },
  { id: 'kuzgun', year: 1991, sale: 'used', name: 'Kuzgun Coupe', maker: 'Toros', price: 27000, hp: 255, mass: 1270, drive: 'FR', shape: 'na', redline: 8200, gears: 6, v1: 58, vtop: 255,
    L: 2.55, fw: 0.52, len: 4.25, wid: 1.78, mu: 1.06, drag: 0.37, cyl: 4, body: 'coupe', color: 0xd4d8dc, desc: 'Dengeli şasi, çığlık atan atmosferik motor.' },
  { id: 'bora', year: 1989, sale: 'used', name: 'Bora R4', maker: 'Erciyes', price: 42000, hp: 330, mass: 1420, drive: 'AWD', shape: 'turbo', redline: 7500, gears: 6, v1: 58, vtop: 262,
    L: 2.62, fw: 0.58, len: 4.50, wid: 1.81, mu: 1.08, drag: 0.42, clF: 0.1, clR: 0.25, cyl: 4, body: 'sedan', wing: 2, color: 0xe8ecf2, desc: 'Ralli kökenli, dört çeker viraj canavarı.' },
  { id: 'atmaca', year: 2022, sale: 'new', name: 'Atmaca GT', maker: 'Toros', price: 68000, hp: 430, mass: 1480, drive: 'FR', shape: 'turbo', redline: 7600, gears: 6, v1: 66, vtop: 295,
    L: 2.68, fw: 0.53, len: 4.50, wid: 1.88, mu: 1.12, drag: 0.40, clF: 0.1, clR: 0.25, cyl: 6, body: 'gt', color: 0xb3122a, desc: 'Uzun burunlu, çift turbolu grand tourer.' },
  { id: 'yildirim', year: 1971, sale: 'used', name: 'Yıldırım V8', maker: 'Bozkır', price: 74000, hp: 490, mass: 1640, drive: 'FR', shape: 'v8', redline: 6800, gears: 6, v1: 70, vtop: 290,
    L: 2.75, fw: 0.55, len: 4.75, wid: 1.92, mu: 1.07, drag: 0.46, cyl: 8, body: 'muscle', color: 0x1d7a45, desc: 'Kaba kuvvet. Gaza saygı göster.' },
  { id: 'simsek', year: 2021, sale: 'new', name: 'Şimşek MR', maker: 'Ege', price: 135000, hp: 570, mass: 1390, drive: 'MR', shape: 'na', redline: 8800, gears: 7, v1: 74, vtop: 328,
    L: 2.65, fw: 0.42, len: 4.52, wid: 1.96, mu: 1.17, drag: 0.40, clF: 0.3, clR: 0.55, hcg: 0.44, R: 0.34, shiftTime: 0.1, roll: 0.62, cyl: 10, body: 'super', color: 0xff6a13, desc: 'Ortadan motorlu süper otomobil.' },
  { id: 'anka', year: 2023, sale: 'new', name: 'Anka LM', maker: 'Ege', price: 290000, hp: 650, mass: 1010, drive: 'MR', shape: 'race', redline: 9000, gears: 6, v1: 88, vtop: 325,
    L: 2.80, fw: 0.45, len: 4.70, wid: 2.00, mu: 1.36, drag: 0.55, clF: 1.0, clR: 1.45, hcg: 0.36, R: 0.34, shiftTime: 0.06, roll: 0.6, cyl: 8, body: 'race', wing: 3, color: 0x101a3a, desc: 'Dayanıklılık yarışları için doğdu. Yere basma kuvveti devasa.' },
  { id: 'karinca', year: 2007, sale: 'new', name: 'Karınca', maker: 'Marmara', price: 11000, hp: 98, mass: 820, drive: 'MR', shape: 'turbo', redline: 6200, gears: 6, v1: 44, vtop: 168,
    L: 1.87, fw: 0.44, len: 2.71, wid: 1.56, mu: 0.94, drag: 0.38, hcg: 0.54, R: 0.27, tw: 1.3, cyl: 3, color: 0x1f6fd6, desc: 'Motoru arkada, park yeri her yerde. Şehrin en kısa yarışçısı.' },
  { id: 'turna', year: 2010, sale: 'new', name: 'Turna 2.0', maker: 'Toros', price: 16500, hp: 152, mass: 1240, drive: 'FF', shape: 'na', redline: 6800, gears: 6, v1: 55, vtop: 218,
    L: 2.65, fw: 0.6, len: 4.27, wid: 1.70, mu: 1.0, drag: 0.36, R: 0.29, tw: 1.4, cyl: 4, color: 0xbfc9a0, desc: 'Sessiz, aerodinamik aile sedanı. Modifiyeye açık.' },
  { id: 'kervan', year: 2010, sale: 'new', name: 'Kervan 4x4', maker: 'Erciyes', price: 21000, hp: 168, mass: 1380, drive: 'AWD', shape: 'turbo', redline: 6000, gears: 6, v1: 48, vtop: 198,
    L: 2.67, fw: 0.56, len: 4.30, wid: 1.82, mu: 0.97, drag: 0.52, hcg: 0.6, R: 0.33, tw: 1.47, cyl: 4, color: 0xd9641c, desc: 'Dört çeker SUV. Yağmurda ve çimde rakiplerinden rahat.' },
  { id: 'yunus', year: 2000, sale: 'new', name: 'Yunus S', maker: 'Ege', price: 36000, hp: 200, mass: 905, drive: 'MR', shape: 'na', redline: 8000, gears: 6, v1: 58, vtop: 242,
    L: 2.33, fw: 0.42, len: 3.70, wid: 1.68, mu: 1.1, drag: 0.38, clR: 0.1, hcg: 0.44, R: 0.3, tw: 1.41, cyl: 4, color: 0x1a33b8, desc: '905 kilo, ortadan motor. Az güçle çok viraj.' },
  { id: 'bulbul', year: 1967, sale: 'used', name: 'Bülbül 1000', maker: 'Marmara', price: 7800, hp: 78, mass: 680, drive: 'FF', shape: 'na', redline: 6500, gears: 4, v1: 50, vtop: 168,
    L: 2.04, fw: 0.62, len: 3.16, wid: 1.41, mu: 0.93, drag: 0.34, hcg: 0.48, R: 0.25, tw: 1.25, cyl: 4, color: 0x17191c, desc: 'Küçücük gövde, dev neşe. Go-kart gibi döner.' },
  { id: 'lodos', year: 1970, sale: 'used', name: 'Lodos 2000 GT', maker: 'Ege', price: 24000, hp: 168, mass: 1040, drive: 'FR', shape: 'na', redline: 7400, gears: 5, v1: 56, vtop: 218,
    L: 2.45, fw: 0.53, len: 4.07, wid: 1.58, mu: 0.98, drag: 0.36, hcg: 0.46, R: 0.26, tw: 1.35, cyl: 6, color: 0xb3122a, desc: 'Yetmişlerin zarif sahil yolu kupesi, sıralı altı silindir.' },
  { id: 'kirlangic', year: 1957, sale: 'used', name: 'Kırlangıç 57', maker: 'Bozkır', price: 62000, hp: 290, mass: 1290, drive: 'FR', shape: 'v8', redline: 6200, gears: 4, v1: 74, vtop: 228,
    L: 2.59, fw: 0.52, len: 4.28, wid: 1.75, mu: 0.95, drag: 0.44, R: 0.3, tw: 1.45, cyl: 8, color: 0x8f1420, desc: 'Krom, beyaz kuşak ve gürleyen V8. Koleksiyon parçası.' },
  { id: 'pasa', year: 1980, sale: 'used', name: 'Paşa V8', maker: 'Bozkır', price: 8900, hp: 205, mass: 1720, drive: 'FR', shape: 'v8', redline: 5200, gears: 4, v1: 64, vtop: 198,
    L: 2.86, fw: 0.56, len: 5.33, wid: 1.90, mu: 0.89, drag: 0.52, hcg: 0.55, R: 0.33, tw: 1.66, cyl: 8, color: 0x174a2c, desc: 'Koltuk rahatlığında makam arabası. Virajda sabır ister.' },
  { id: 'hisar', year: 1981, sale: 'used', name: 'Hisar DV', maker: 'Ege', price: 29000, hp: 200, mass: 1230, drive: 'MR', shape: 'na', redline: 6500, gears: 5, v1: 58, vtop: 222,
    L: 2.41, fw: 0.4, len: 4.12, wid: 1.83, mu: 1.0, drag: 0.36, hcg: 0.44, R: 0.31, tw: 1.52, cyl: 6, color: 0x9aa0a5, desc: 'Fırçalanmış çelik gövde, kama burun, arkada V6.' },
  { id: 'meltem', year: 1986, sale: 'used', name: 'Meltem 1.8', maker: 'Toros', price: 8200, hp: 122, mass: 1040, drive: 'FR', shape: 'na', redline: 7200, gears: 5, v1: 52, vtop: 198,
    L: 2.53, fw: 0.54, len: 4.40, wid: 1.68, mu: 0.95, drag: 0.42, R: 0.28, tw: 1.44, cyl: 4, color: 0x9a1420, desc: 'Arkadan itişli köşeli sedan. Drift okulunun demirbaşı.' },
  { id: 'katir', year: 1989, sale: 'used', name: 'Katır V8', maker: 'Bozkır', price: 9800, hp: 182, mass: 1480, drive: 'FR', shape: 'v8', redline: 5600, gears: 5, v1: 50, vtop: 188,
    L: 2.74, fw: 0.57, len: 4.80, wid: 1.70, mu: 0.91, drag: 0.56, hcg: 0.6, R: 0.34, tw: 1.32, cyl: 8, color: 0xd8d2c0, desc: 'İş kamyoneti. Kasası boşken arkası pek oynak.' },
  { id: 'findik', year: 1995, sale: 'used', name: 'Fındık 1.4', maker: 'Marmara', price: 5600, hp: 92, mass: 950, drive: 'FF', shape: 'na', redline: 6600, gears: 5, v1: 49, vtop: 182,
    L: 2.54, fw: 0.62, len: 4.04, wid: 1.69, mu: 0.95, drag: 0.38, R: 0.29, tw: 1.51, cyl: 4, color: 0x0f4a4a, desc: 'Ucuz, hafif, dayanıklı. İkinci el pazarının klasiği.' },
  { id: 'imbat', year: 1968, sale: 'legend', name: 'İmbat Yarış', maker: 'Toros', price: 52000, hp: 208, mass: 930, drive: 'FR', shape: 'na', redline: 8200, gears: 5, v1: 58, vtop: 218,
    L: 2.42, fw: 0.53, len: 4.07, wid: 1.52, mu: 1.1, drag: 0.42, hcg: 0.46, R: 0.26, tw: 1.26, roll: 0.6, cyl: 4, color: 0x5a1016, desc: 'Yarış için soyulmuş station wagon. Her viraja yan girer.' },
  { id: 'keci', year: 1985, sale: 'legend', name: 'Keçi 6R', maker: 'Erciyes', price: 165000, hp: 410, mass: 1030, drive: 'AWD', shape: 'na', redline: 8800, gears: 5, v1: 62, vtop: 238,
    L: 2.40, fw: 0.46, len: 4.07, wid: 1.88, mu: 1.14, drag: 0.6, clF: 0.35, clR: 0.5, hcg: 0.48, R: 0.32, tw: 1.62, shiftTime: 0.14, cyl: 6, color: 0x1f3fc0, desc: 'Ralli efsanesi. Ortada V6, dört teker çekiş, dev kanat.' },
  { id: 'kasirga', year: 1970, sale: 'legend', name: 'Kasırga CA', maker: 'Bozkır', price: 420000, hp: 650, mass: 840, drive: 'MR', shape: 'race', redline: 7600, gears: 5, v1: 96, vtop: 312,
    L: 2.44, fw: 0.43, len: 4.25, wid: 2.05, mu: 1.34, drag: 0.72, clF: 0.95, clR: 1.6, hcg: 0.36, R: 0.32, tw: 1.6, shiftTime: 0.12, roll: 0.6, cyl: 8, color: 0xe8ecf2, desc: 'Arkasındaki fanlarla yere yapışan yasaklı prototip.' },
  { id: 'alev', year: 2024, sale: 'new', name: 'Alev X', maker: 'Ege', price: 520000, hp: 980, mass: 1540, drive: 'AWD', shape: 'turbo', redline: 8200, gears: 7, v1: 88, vtop: 352,
    L: 2.64, fw: 0.45, len: 4.32, wid: 1.98, mu: 1.21, drag: 0.42, clF: 0.4, clR: 0.7, hcg: 0.42, R: 0.36, tw: 1.63, shiftTime: 0.05, roll: 0.58, cyl: 8, color: 0x14161a, desc: 'Dört çekerli hiper otomobil. 980 beygir, sıfır mazeret.' },
].map((c) => ({ ...base, ...c }));

export const MAKERS = ['Marmara', 'Toros', 'Erciyes', 'Ege', 'Bozkır'];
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
