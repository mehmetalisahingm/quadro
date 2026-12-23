# Denge raporu: karıştırma, döndürme, altın harf, joker (#215)

11 Aralık 2026. Her satır 10.000 oyun (tohum 1–10.000), toplam 60.000 oyun. Parçalar oyundaki kelime
üreticisinden (mobilin `GENERATOR_OPTIONS` ayarı), sözlük uygulamadaki 2.442 kelimelik proje listesi.

## Sonuç

- Erken bitiş hedefi (makul botta ilk 20 hamlede < %1) iki modda da tutuyor: güçler kapalı %0,03, açık %0,01.
- Güçler makul botun oyununu ortancada 79 hamleden 90'a uzatıyor (+%14), ortalama skoru %29 artırıyor.
- Öneri: oranlar olduğu gibi kalsın (`goldRate` 0,1, `jokerRate` 0,02, `maxShuffles` 3). Son karar gerçek
  oyuncu verisiyle verilmeli.

## Ölçümler

| Bot | Güçler | İlk 20 hamlede biten | Hamle p10 / p50 / p90 | Ortalama skor | Kelime/oyun | 300 hamle sınırına ulaşan |
|---|---|---|---|---|---|---|
| `random` | kapalı | %53,38 | 15 / 20 / 27 | 416 | 3,24 | %0 |
| `random` | açık | %34,48 | 17 / 22 / 29 | 549 | 3,83 | %0 |
| `greedy` (makul) | kapalı | %0,03 | 48 / 79 / 127 | 7.256 | 52,53 | %0 |
| `greedy` (makul) | açık | %0,01 | 54 / 90 / 149 | 9.347 | 60,30 | %0,06 |
| `builder` (usta) | kapalı | %0,01 | 62 / 114 / 212 | 11.708 | 84,40 | %1,6 |
| `builder` (usta) | açık | %0,01 | 74 / 139 / 261 | 15.740 | 100,52 | %5,7 |

Güçler açıkken oyun başına ortalama kullanım:

| Bot | Döndürme | Karıştırma | Altın harfli kelime | Joker |
|---|---|---|---|---|
| `random` | 0,84 | 0,03 | 0,51 | 0,51 |
| `greedy` | 0,95 | 0,60 | 7,61 | 2,02 |
| `builder` | 1,39 | 1,18 | 12,92 | 3,15 |

## Yorum

- Güçler iyi oynayana daha çok yarıyor: ortanca hamle artışı makul botta %14, usta botta %22. Karıştırma
  hakkı 6+ harfli kelimeyle kazanıldığı için bu beklenen yönde.
- Skor, oyun uzunluğundan hızlı artıyor. Hamle başına kelime neredeyse aynı (makul botta 0,625 ve 0,623);
  farkın olası ana kaynağı altın harfin çift puanı. Güçler tek tek ölçülmediği için bu bir çıkarımdır.
- Usta botun güçler açık oyunlarının %5,7'si hamle sınırında kesildi; gerçek ortalamaları tablodakinden yüksek.

## Sınırlar

- Botlar sözlüğün tamamını bilir ve her hamleyi dener. İnsan oyuncunun süresi ya da skoru bu sayılardan okunamaz.
- Bot döndürme ve karıştırmayı yalnız sıkışınca kullanır, altın harfi özellikle kovalamaz. Güçlerin etkisi
  bilinçli kullanan birinde daha büyük olabilir.
- Dört güç birlikte açılıp kapatıldı; tek tek katkıları ölçülmedi.
- Sözlük 2.442 kelimelik proje listesi. #204 ile sözlük büyürse ölçüm tekrarlanmalı.
- Kurtarma kullanılmadı.

## Yeniden üretme

`packages/words-dictionary` içinde (20 çekirdekli makinede yaklaşık 37 dakika):

```bash
npm run simulate -- --dictionary ../../apps/mobile/assets/dictionary/test.tr.json --seeds 10000 \
  --sources word --modes classic,abilities --policies random,greedy,builder --out local/denge.json
```
