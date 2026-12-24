# Apex Turismo

Tarayıcıda çalışan, Gran Turismo 4 döneminin sürüş simülatörlerinden esinlenen bir yarış oyunu. Kurulum ve derleme gerektirmez.

![Karlıdağ Geçidi'nde yarış](docs/karlidag.jpg)
![Mavi Koy Sahil Pisti](docs/sahil.jpg)
![Liman Sokakları, gece](docs/gece-tekrar.jpg)

## Oyna

**https://desigirci.github.io/apex-turismo/** Bilgisayarda ve telefonda, kurulum olmadan.

![Yağmurda gece yarışı](docs/yagmur.jpg)
![Gün batımında dağ geçidi](docs/gunbatimi.jpg)

## İçerik

- **24 araç:** Sıfır modeller, ikinci el araçlar ve nadir yarış arabaları. Hepsinin kendi motor sesi ve fizik ayarı var.
- **Sıfır ve ikinci el pazarı:** İlanlar birkaç oyun gününde bir değişir. İkinci el araçların kilometresi, motor, şasi ve yağ durumu performansı etkiler. Garajda bakım, yükseltme, ayar, boya, jant ve satış yapılır.
- **Yarış türleri:** Tek yarış, 8 şampiyona, eleme, dayanıklılık (lastik aşınması), 400 metre kalkış, drift, sollama görevleri, zamana karşı (hayalet araçla) ve 6 lisans testi.
- **5 pist, iki yönde:** Mavi Koy Sahil, Karlıdağ Geçidi, Yedi Tepe Gece, Bozkır Hız Halkası, Liman Sokakları. Gündüz, gün batımı, yağmur ve gece seçenekleri.
- **Görüntü:** HDR işleme, bloom, ortam gölgesi, hareket bulanıklığı, ıslak zeminde ekran uzayı yansımaları, araç boyasında canlı çevre yansıması. Kalite ayarlardan seçilir; oyun yavaşlarsa kendisi düşürür.
- **Telefon:** Yatay direksiyon sürgüsü, ok tuşları veya telefonu eğme; kaymalı fren ve gaz pedalları, otomatik gaz, titreşim, ana ekrana ekleme.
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
