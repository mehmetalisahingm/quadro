# Quadro Words tasarım temeli (#214)

Web'deki [tasarım sistemiyle](../DESIGN_SYSTEM.md) aynı aile: sıcak kâğıt zemin, koyu mürekkep, sarı harf kareleri, teal vurgu. Bu belge yalnız mobilin ek kurallarını içerir.

## Kaynaklar

- Renkler: `apps/mobile/src/theme.ts` (açık ve koyu).
- Ölçüler: `apps/mobile/src/design/tokens.ts`: boşluk, köşe, yazı, hareket süresi, 48 dp dokunma hedefi.
- Kontrast denetimi: `apps/mobile/src/design/theme.test.ts`. Renk değişikliği testten geçmeden birleşmez.

## Kurallar

| Kural | Eşik |
|---|---|
| Metin / zemin | en az 4.5:1 |
| Hücre çizgisi, harf çerçevesi, vurgu çerçevesi / zemin | en az 3:1 |
| Dokunma hedefi | en az 48 × 48 dp |
| Durum | yalnız renkle değil: konabilir hücre düz çerçeve, önizleme kesikli çerçeve, harf karesi çerçeveli |

## Bu PR'daki ölçülen düzeltmeler

| Öğe | Önce | Sonra |
|---|---|---|
| Açık tema harf karesi / boş hücre | 1.50 (yalnız renk) | 3.68 çerçeve |
| Açık tema boş hücre çizgisi | 1.46 | 3.40 |
| Koyu tema boş hücre çizgisi | 1.37 | 3.29 |
| Açık tema önizleme | 1.40 (yalnız renk) | kesikli vurgu çerçevesi, 6.28 |
| Koyu tema önizleme harfi | 3.54 | ana metin rengi |
| Ayarlar, oyun sonu düğmeleri | 32–44 dp | 48 dp |

## Sonraki adımlar

Tasarım dosyası ve ekran akışları, renk körlüğü simülasyonuyla cihaz kontrolü, tema seçimi (#217'deki ücretsiz temalar), istatistik, günlük görev ve mağaza ekranları, ikon ve ses. Görsel karar sahibi Mehmet.
