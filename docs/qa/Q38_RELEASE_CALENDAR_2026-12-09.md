# Q38 — Yayın takvimi, 9 Aralık 2026 başlangıçlı

Karar: Mehmet, 5 Aralık 2026 ("takvimi yeniden tarihleyelim, geçmiş oyuncu kayıtlarını koruyalım").

## Ne değişti

- 48 günlük bulmaca, 11 Kasım başlangıçlı taslak takvimden (#163) **28 gün** ileri alındı: `q-001` → **2026-12-09**, `q-048` → **2027-01-25**. 28 gün tam dört hafta olduğu için her bulmaca haftanın aynı gününde kalır.
- Kimlikler, gruplar, kelimeler, revizyonlar ve durumlar değişmedi. Kör tahtalar ve editoryal kayıtlar aynı tarihle taşındı.
- #184'teki onaylar korunur: Utku'nun 6 Kasım kör denemesi bulmacanın içeriğine verilmiştir, tarihe değil.

## Geçmiş oyuncu kayıtları neden etkilenmez

- `q-` bulmacalarının hiçbiri bugüne kadar yayınlanmadı; oyuncular 9 Aralık'tan önceki her günde yedek havuzu (`daily-reserve.json`) oynadı. Yedek havuza dokunulmadı.
- Oyun kaydı, seri ve istatistik gün anahtarıyla tutulur. Taşınan bulmacaların tümü 9 Aralık ve sonrasında; geçmiş hiçbir gün için içerik değişmez.
- Yayın kapısı aynı: yalnız `status: "published"` sunulur. Onaysız bir günde oyuncu yine yedek havuzu görür.

## Durum (5 Aralık ölçümü)

`npm run release:stock -- --start 2026-12-09 --as-of 2026-12-05`

| Ölçüm | Değer |
| --- | --- |
| 9 Aralık–7 Ocak takviminde onaylı | 12/30 |
| İlk 14 gün (9–22 Aralık) onaylı | 12/14 |
| Eksik onay (ilk 14 gün) | `q-004` (12 Aralık), `q-005` (13 Aralık) |

5 Aralık'ta Utku üç bulmacayı kör oynadı: `q-009` onaylandı ve yayına açıldı (revizyon 4, zorluk sırası düzeltildi). `q-004` ve `q-005`'i de onayladı, ama bu ikisinin yazarı Utku olduğu için yazar dışından yayın onayı Mehmet'te; Mehmet onaylayınca ilk 14 gün tamamlanır. `q-008`, `q-011` ve `q-009`'daki grup değişikliklerinin (#184) son onayı da Mehmet'tedir.

## Takvim

| Gün | Bulmaca | Rev | Durum |
| --- | --- | ---: | --- |
| 2026-12-09 | `q-001` | 1 | **onaylı** |
| 2026-12-10 | `q-002` | 1 | **onaylı** |
| 2026-12-11 | `q-003` | 1 | **onaylı** |
| 2026-12-12 | `q-004` | 1 | published |
| 2026-12-13 | `q-005` | 2 | draft |
| 2026-12-14 | `q-006` | 1 | **onaylı** |
| 2026-12-15 | `q-007` | 1 | **onaylı** |
| 2026-12-16 | `q-008` | 2 | **onaylı** |
| 2026-12-17 | `q-009` | 4 | **onaylı** |
| 2026-12-18 | `q-010` | 1 | **onaylı** |
| 2026-12-19 | `q-011` | 2 | **onaylı** |
| 2026-12-20 | `q-012` | 1 | **onaylı** |
| 2026-12-21 | `q-013` | 1 | **onaylı** |
| 2026-12-22 | `q-014` | 1 | **onaylı** |
| 2026-12-23 | `q-015` | 1 | draft |
| 2026-12-24 | `q-016` | 1 | draft |
| 2026-12-25 | `q-017` | 1 | draft |
| 2026-12-26 | `q-018` | 2 | draft |
| 2026-12-27 | `q-019` | 2 | draft |
| 2026-12-28 | `q-020` | 1 | draft |
| 2026-12-29 | `q-021` | 2 | draft |
| 2026-12-30 | `q-022` | 2 | draft |
| 2026-12-31 | `q-023` | 1 | draft |
| 2027-01-01 | `q-024` | 1 | draft |
| 2027-01-02 | `q-025` | 1 | draft |
| 2027-01-03 | `q-026` | 1 | draft |
| 2027-01-04 | `q-027` | 1 | draft |
| 2027-01-05 | `q-028` | 1 | draft |
| 2027-01-06 | `q-029` | 1 | draft |
| 2027-01-07 | `q-030` | 1 | draft |
| 2027-01-08 | `q-031` | 1 | draft |
| 2027-01-09 | `q-032` | 1 | draft |
| 2027-01-10 | `q-033` | 1 | draft |
| 2027-01-11 | `q-034` | 1 | draft |
| 2027-01-12 | `q-035` | 1 | draft |
| 2027-01-13 | `q-036` | 1 | draft |
| 2027-01-14 | `q-037` | 1 | draft |
| 2027-01-15 | `q-038` | 1 | draft |
| 2027-01-16 | `q-039` | 1 | draft |
| 2027-01-17 | `q-040` | 1 | draft |
| 2027-01-18 | `q-041` | 1 | draft |
| 2027-01-19 | `q-042` | 1 | draft |
| 2027-01-20 | `q-043` | 1 | draft |
| 2027-01-21 | `q-044` | 1 | draft |
| 2027-01-22 | `q-045` | 1 | draft |
| 2027-01-23 | `q-046` | 1 | draft |
| 2027-01-24 | `q-047` | 1 | draft |
| 2027-01-25 | `q-048` | 1 | draft |
