# Quadro Words: Google Play mağaza ve gizlilik taslağı (#211, #223)

**Durum: taslak.** Hiçbir şey Play Console'a girilmedi. Uygulama adı, metinler, yaş hedefi ve beyanlar sahibin onayından sonra, sahibin kendi hesabından girilir. Beyanlar **bugünkü koda** göre yazıldı; reklam (#209), satın alma (#220), hesap (#218) ya da ağ gönderimi eklenince bu belge ve Play beyanı aynı PR'da güncellenir.

## Mağaza kaydı

| Alan | Sınır | Türkçe | İngilizce (sonraki faz) |
|---|---|---|---|
| Uygulama adı | 30 | Quadro Words | Quadro Words |
| Kısa açıklama | 80 | Harf parçalarını yerleştir, kelime kur, tahtayı temizle. İnternetsiz oyna. | Place letter pieces, build words, clear the board. Play offline. |

### Uzun açıklama (TR)

```text
Quadro Words, harf parçalarını 7×7 tahtaya yerleştirip kelime kurduğun sakin bir bulmaca oyunu.

NASIL OYNANIR
• Tepside üç harf parçası var. Birini sürükleyip tahtaya bırak ya da dokunarak seç ve yerleştir.
• Yan yana ya da alt alta bir kelime kurduğunda kelime silinir ve puan kazanırsın.
• Uzun kelimeler ve aynı hamlede birden çok kelime daha çok puan getirir.
• Hiçbir parça sığmayınca oyun biter. Rekorunu geçmeye çalış.

NEDEN QUADRO WORDS
• Açar açmaz oynarsın: hesap, giriş ya da zorunlu ekran yok.
• İnternet gerekmez. Oyun her hamlede cihazına kaydedilir; uygulama kapansa da kaldığın yerden devam edersin.
• Türkçe kelimelerle tasarlandı.
• Açık ve koyu tema, titreşim ayarı, ekran okuyucu desteği ve dokunarak yerleştirme.
• Spoilersız sonuç paylaşımı: yalnız puan ve kelime sayısı paylaşılır.

Geri bildirim ve destek: https://playquadro.com.tr/iletisim
Gizlilik politikası: https://playquadro.com.tr/gizlilik-politikasi
```

Metindeki her iddia bugünkü uygulamada var. Gelecek özellikler (günlük oyun, görevler, İngilizce sözlük) mağazaya ancak sürümde çıktıklarında yazılır.

## Veri güvenliği formu (bugünkü kod)

| Soru | Cevap | Dayanak |
|---|---|---|
| Uygulama kullanıcı verisi topluyor ya da paylaşıyor mu? | **Hayır** | `apps/mobile/src` içinde ağ isteği yok; kayıt, rekor, ayar ve ölçüm yalnız cihazda (`expo-sqlite`). |
| Veriler aktarım sırasında şifreleniyor mu? | Uygulanamaz | Aktarım yok. |
| Kullanıcı verisinin silinmesini isteyebilir mi? | Evet, uygulama içinde | Ayarlar → "Kayıtlı verileri sil". |
| Hesap oluşturma | Yok | Hesap silme bağlantısı gerekmez; #218 hesap eklerse zorunlu olur. |

Cihazda kalan anonim ölçüm (#237) Play tanımına göre "toplama" değildir, çünkü cihazdan çıkmaz. Gönderim eklenirse "Uygulama etkinliği" ve "Uygulama bilgileri ve performansı" beyan edilir ve rıza istenir.

## Diğer beyanlar

| Beyan | Taslak cevap | Not |
|---|---|---|
| Reklam içeriyor mu? | **Hayır** (bugün) | AdMob açılınca "Evet" olur ve `app-ads.txt` gerekir. |
| Uygulama içi satın alma | Yok (bugün) | #220 ile değişir. |
| Hedef yaş grubu | **Önerim: 13+** | 13 altı seçilirse Aileler politikası ve reklam kısıtları devreye girer. Sahip kararı. |
| İçerik derecelendirmesi | Şiddet, kumar, kullanıcı etkileşimi, konum paylaşımı yok | Sözlükte uygunsuz kelime denetimi (#216) bitmeden yayın yok. |
| Uygulama erişimi | Kısıtlama yok | Giriş gerekmediği için inceleme hesabı gerekmez. |
| Haber uygulaması / sağlık / finans | Hayır | |
| Gizlilik politikası URL'si | https://playquadro.com.tr/gizlilik-politikasi | **Uygulamayı kapsamıyor**; yayın öncesi mobil bölümü eklenmeli (aşağıda). |

## Gizlilik politikasına eklenecek mobil bölüm (öneri)

```text
Quadro Words Android uygulaması
Uygulama hesap istemez ve internete veri göndermez. Oyun durumu, rekorlar, ayarlar ve oynanış sayıları
(oturum, hamle ve kelime sayısı gibi) yalnız cihazınızda saklanır; kelimeleriniz ya da kimliğiniz
kaydedilmez. Bu verileri uygulamada Ayarlar > "Kayıtlı verileri sil" ile silebilir ya da uygulamayı
kaldırarak tamamen kaldırabilirsiniz. Reklam, satın alma veya hesap özelliği eklenirse bu bölüm ve
Google Play veri güvenliği beyanı güncellenir.
```

Politika sayfası web tarafında Mehmet'in alanında; metin onaylanınca ayrı PR açılır.

## Görseller

| Varlık | Ölçü | Durum |
|---|---|---|
| Uygulama simgesi | 512 × 512 PNG | Yok; özgün tasarım gerekir (#214) |
| Öne çıkan görsel | 1024 × 500 | Yok |
| Telefon ekran görüntüleri | en az 2, önerilen 4–8, dikey | Yok; gerçek cihazdan, gerçek oyun |
| Tanıtım videosu | isteğe bağlı | Yok |

Önerilen ekran görüntüsü sırası: ilk açılış tahtası, kelime silinme anı, oyun sonu ve paylaşım, koyu tema, ayarlar ve erişilebilirlik.

## Yayından önce açık kalanlar

- Sahip: uygulama adı ve marka kontrolü, uygulama kimliği (`tr.com.playquadro.words`; Play'e kaydedilince değişmez), yaş hedefi, metin onayı.
- Sözlük lisansı ve uygunsuz kelime denetimi (#204, #216).
- Gizlilik politikasına mobil bölüm.
- Simge ve ekran görüntüleri.
- Yeni kişisel hesaplarda kapalı test kuralı (#212): Google'ın güncel şartı yayın zamanında yeniden doğrulanmalı.
