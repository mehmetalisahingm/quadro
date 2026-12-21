# Quadro Words: cihaz kabul matrisi (#210)

**Durum: cihazda hiçbir satır koşulmadı.** Boş satır geçti sayılmaz. Her koşuda cihaz, Android sürümü, uygulama sürümü, commit, tarih ve koşan kişi yazılır; hata için ekran kaydı eklenir.

En az iki fiziksel cihaz: **düşük** (3 GB RAM sınıfı) ve **orta**.

| # | Senaryo | Beklenen | Düşük | Orta |
|---|---|---|---|---|
| 1 | Soğuk açılış, ilk kurulum | Zorunlu ekran yok; ilk hamle 5 sn içinde yapılabiliyor | | |
| 2 | Uçak modunda kurulum sonrası açılış ve tam oyun | Ağ olmadan oynanıyor | | |
| 3 | Sürükle-bırak: geçerli, geçersiz, tahta dışı | Doğru hücre; geçersizde parça tepsiye döner | | |
| 4 | Sürüklerken ikinci parmak | Tek hamle; parça takılı kalmaz | | |
| 5 | Sürüklerken geri tuşu / uygulama değiştirme / gelen çağrı | Parça kaybolmaz, hamle iki kez işlenmez | | |
| 6 | Döndürme ve bölünmüş ekran | Dikey kalır; tahta taşmaz | | |
| 7 | Hamleden hemen sonra süreci öldürme | Son hamleden devam | | |
| 8 | Telefonu yeniden başlatma | Son hamleden devam | | |
| 9 | 320 dp, 480 dp, tablet; yazı boyutu %200 | Kesilme ve üst üste binme yok | | |
| 10 | TalkBack ile dokunarak oynama | Parça ve hücre okunur, yerleştirilir | | |
| 11 | Hareketi azalt açık | Animasyonlar azalır, oyun tam | | |
| 12 | Açık / koyu tema | Metinler okunur | | |
| 13 | 10 dk oyun, sürükleme karesi | 60 fps hedefi; düşen kare oranı yazılır | | |
| 14 | 30 dk oyun, pil ve ısınma | Pil yüzdesi farkı yazılır | | |
| 15 | 30 dk oyun, bellek | Sürekli artış yok | | |
| 16 | Çökme / ANR | 0 | | |
| 17 | Kayıtlı verileri sil | Oyun, rekor, ayar ve ölçüm sıfırlanır | | |
| 18 | Türkçe / İngilizce arayüz (#235) | Taşma ve karışık dil yok | | |

## Ölçüm komutları

```bash
adb shell am force-stop tr.com.playquadro.words
adb shell am start -W tr.com.playquadro.words/.MainActivity
adb shell dumpsys gfxinfo tr.com.playquadro.words
adb shell dumpsys meminfo tr.com.playquadro.words
```

Performans satırları geliştirme derlemesinde değil, `preview` APK'sında ölçülür.

## Sonraki işlerin kabul satırları

Kod geldikçe eklenir: ödüllü devam ve rıza (#209), satın alma / geri yükleme / iade (#220), hesap ve eşitleme (#218), bildirim (#217).

## Ölçümde bilinçli olarak olmayanlar

Ağ gönderimi (rıza ve Play veri güvenliği beyanı gerekir), çökme raporlama hizmeti (hesap ve sahip onayı gerekir), reklam tıklaması (izlenmez), gelir (yalnız AdMob raporu). D1/D7 cihaz içinde hesaplanır; gönderim olmadan toplu oran çıkmaz.
