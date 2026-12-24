# Apex Turismo

Tarayıcıda çalışan, Gran Turismo 4 döneminin sürüş simülatörlerinden esinlenen bir yarış oyunu. Kurulum ve derleme gerektirmez.

![Karlıdağ Geçidi'nde yarış](docs/karlidag.jpg)
![Mavi Koy Sahil Pisti](docs/sahil.jpg)
![Gece parkurunda tekrar izleme](docs/gece-tekrar.jpg)

## İçerik

- **Yarış:** 6 araçlık grid, üç zorluk seviyesi. Rakipler oyuncuyla aynı fizik modelini kullanır.
- **Zamana Karşı:** En iyi turun hayalet araç olarak kaydedilir.
- **Lisans Merkezi:** Altın, gümüş ve bronz hedefli 6 test.
- **Garaj ve Galeri:** 8 araç, motor/lastik/ağırlık/süspansiyon yükseltmeleri, şasi ayarları, boya, 5 jant tipi, jant rengi ve kişisel plaka.
- **Pistler:** Mavi Koy Sahil Pisti, Karlıdağ Geçidi, Yedi Tepe Gece Parkuru.
- **Çevre:** Fotoğraf tabanlı gökyüzü ve zemin, ağaçlar, tribünler, pit binası, bariyerler.
- **Tekrar izleme:** TV kameralarıyla yarış tekrarı.

## Kontroller

| İşlev | Tuş |
|---|---|
| Gaz / Fren ve geri | ↑ ↓ veya W S |
| Direksiyon | ← → veya A D |
| El freni | Boşluk |
| Manuel vites | E yukarı, Q aşağı |
| Kamera / Arkaya bak | C / B |
| Piste dön / Duraklat | R / Esc |

Gamepad ve dokunmatik ekran da desteklenir.

## Fizik

240 Hz sabit adımla çözülen dört tekerlekli model: boyuna ve yanal kaymayı birleştiren lastik eğrisi, yüke duyarlı tutunma, ağırlık transferi, yere basma kuvveti, tork eğrisi, debriyaj, sınırlı kaymalı diferansiyel (FF, FR, MR, AWD), ABS, TCS ve ASM.

## Ses

Ses dosyası kullanılmaz. Motor sesi, her silindirin egzoz darbesini egzoz borusu ve susturucu modelinden geçirerek açılışta hesaplanır; araçlar silindir sayısı, ateşleme düzeni, boru boyu ve turboya göre farklı duyulur. Lastik, rüzgâr, bordür, çakıl ve tribün sesleri de kodla üretilir.

## Yerelde çalıştırma

```bash
npm start   # http://localhost:8080 (Python 3 gerekir)
npm test    # fizik ve yapay zekâ testleri
```

## Notlar

Tüm araç adları, markalar ve pistler hayalidir. 3B araç modelleri Daniel Zhabotinsky, Khronos Group ve Unity Fan tarafından açık lisanslarla (CC BY 4.0 ve CC0) paylaşıldı; ayrıntılar `assets/cars/LICENSES.md` dosyasındadır. Gökyüzü, ağaç, zemin ve bina cephesi görselleri [Poly Haven](https://polyhaven.com) ve [ambientCG](https://ambientcg.com) kaynaklıdır (CC0); liste `assets/env/LICENSES.md` dosyasındadır. Bu proje Sony Interactive Entertainment veya Polyphony Digital ile bağlantılı değildir. 3B çizim için [Three.js](https://threejs.org) (MIT) kullanılır; lisansı `vendor/three-LICENSE.txt` dosyasındadır.
