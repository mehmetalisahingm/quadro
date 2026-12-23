# Quadro Words — Android uygulaması

Epic #202 · iskelet #203. Expo SDK 58 (React Native 0.88) + TypeScript. Oyun kuralları
`packages/words-engine` içindeki platformdan bağımsız motorda; bu klasör yalnız mobil arayüzdür.

Oyun ekranı (#207): 7×7 tahta, 3 parçalık tepsi, sürükle-bırak ve dokunarak yerleştirme. Tam
tasarım sistemi ve diğer ekranlar #214'te gelir.

> **Sözlük:** Şimdilik projenin kendi test listesinden derlenmiş `assets/dictionary/test.tr.json`
> (2.442 kelime) kullanılıyor. Lisanslı sözlük (#204) sahip ve hukuki onaydan sonra aynı derleyiciyle
> üretilip bunun yerini alır. Derleyici: `packages/words-dictionary`.

## Kurulum

Kök web projesinden bağımsızdır; kendi `package.json` ve kilit dosyası vardır.

```bash
cd apps/mobile
npm ci
npm run typecheck
npm run lint
npm run doctor
```

Motor testleri:

```bash
cd packages/words-engine
npm ci
npm test
```

## Kayıt (#208)

- Her hamle anında cihaza yazılır; uygulama arka plana geçince bir kez daha yazılır. Süreç
  öldürülse ya da telefon yeniden başlasa bile açılışta son hamleden devam edilir.
- Depo: `expo-sqlite` anahtar-değer tablosu. Her yazma kendi SQLite işleminde yapılır, yarım
  değer kalmaz. Web önizlemesinde localStorage.
- Kayıtlar ayrı tutulur ve her okumada doğrulanır:
  - `quadro-words:game:v1`: motorun sürümlü snapshot'ı (`parseState` ile doğrulanır),
  - `…:game:v1:backup`: bir önceki iyi kayıt; ana kayıt bozulursa oradan devam edilir,
  - `quadro-words:game-meta:v1`: oyunun en uzun kelimesi ve kurtarma kullanıldı mı,
  - `quadro-words:records:v1`: desteksiz ve destekli rekor ayrı, oyun ve kelime sayısı,
  - `quadro-words:settings:v1`: titreşim, öğretici, dil tercihi ve son mod,
  - `…:game:v1:daily`, `…:game:v1:weekly` (+ yedek ve meta): günlük ve haftalık modun süren oyunu,
  - `quadro-words:progress:v1`: XP, sezon, görev sayaçları, alınan ödüller ve seri.
- Motor sürümü değişirse eski oyun devam ettirilmez (rekorlar korunur).
- Ayarlar → "Kayıtlı verileri sil" (onay adımlı) bu cihazdaki tüm Quadro Words verisini siler.
- Kayıt mantığı `src/persistence/persistence.ts` içinde ve platformdan bağımsız;
  `npm test` bellek içi depoyla test eder (yazma sırasında süreç öldürülmesi dahil).

## İlerleme (#217)

`src/progress` saf mantıktır. `session.ts` oyunu ilerlemeye bağlar: her başarılı hamle sayılır, ilerleme
`quadro-words:progress:v1` kaydına yazılır. Ayarlar panelinde seviye, sezon XP ve kalan gün, günlük ve
haftalık görevler ve seri görünür; biten görevin XP ödülü oradan alınır.

- Modlar: **Sonsuz** (rastgele tohum), **Günlük** (Türkiye gününün ortak tahtası), **Haftalık** (haftanın
  ortak tahtası). Her modun süren oyunu ayrı kaydedilir; mod değişince bırakılan oyun kaybolmaz.
- Günlük oyun bitince +100 XP ve seri günde bir kez işlenir; tahta yeniden oynanabilir. Dönemi geçmiş
  kayıtlı oyun açılışta ya da mod değişiminde yeni dönemin tahtasıyla değişir (açık uygulamada gece
  yarısı geçerse oyun kendi gününe yazılır).
- Rekor sonsuz modun rekorudur; ortak tahtaların skor tablosu hesap ve sunucu kararından sonra gelir.

- Gün Türkiye saatiyle (UTC+3) değişir; günlük ve haftalık tohum herkeste aynıdır ve motor sürümünü içerir.
- Her ödülün dönemli kimliği vardır ve bir kez ödenir; saati geri almak ödülü yeniden açmaz. Saati
  ileri almak çevrimdışı engellenemez; ödüller bu yüzden yalnız XP ve ücretsiz temadır.
- Seri: her yedi günde bir dinlenme hakkı (en çok iki); kaçırılan gün haktan düşer.
- Aynı hamle iki kez sayılmaz (`gameId` + `seq`). Bozuk kayıt reddedilir.

## Ölçüm (#210)

- `src/metrics`: son 30 günün oturum, hamle, kelime, oyun sonu ve ilk hamle süresi **sayıları**. Kimlik
  ve oyun içeriği yok, ağa hiçbir şey gönderilmez. "Kayıtlı verileri sil" ölçümü de siler.
- Cihaz kabul listesi: [`docs/qa/Q210_MOBILE_QA.md`](../../docs/qa/Q210_MOBILE_QA.md).

## Arayüz dili (#216)

- Metinler `src/i18n/tr.ts` (kaynak) ve `src/i18n/en.ts` içinde. Yeni metin önce `tr.ts`'e eklenir;
  `en.ts`'te karşılığı yoksa derleme hata verir. Yer tutucu uyumunu `i18n.test.ts` denetler.
- Ayarlar → Dil: cihaz dili, Türkçe, English. Cihaz dili Türkçe değilse arayüz İngilizce açılır.
- Dil değişimi oyun durumuna dokunmaz; tercih ayar kaydında tutulur. Dil alanı olmayan eski
  kayıtlar cihaz dilini kullanır.
- Bu yalnız arayüzdür: oyundaki kelimeler Türkçe kalır. İngilizce sözlük ve dile göre ayrı skor
  tabloları lisans kararından sonra gelir.

## Web önizlemesi (yalnız geliştirme)

Cihaz olmadan arayüzü görmek için: `npm run web`. Gesture Handler ve Reanimated web'de de çalışır,
ama dokunma hissi, titreşim ve performans yalnız gerçek Android cihazda doğrulanır.

## Cihazda çalıştırma

Uygulama ileride reklam (AdMob, #209) ve Play Billing (#220) gibi yerel modüller kullanacağı için
Expo Go yerine **development build** ile çalışır.

- **Yerel derleme** (Android Studio ve SDK kurulu olmalı): `npm run android`. `android/` klasörü
  üretilen çıktıdır ve git'e girmez (Continuous Native Generation).
- **Windows'ta yol sınırı:** Android SDK'daki CMake 3.22.1'in ninja'sı 260 karakterden uzun yolları açamaz.
  Projeyi kısa bir klasöre (ör. `C:\qw`) koy ve uygulama modülünde CMake 3.31.6 kullan.
- **EAS derlemesi:** `eas build --profile development --platform android`. Çıkan APK cihaza
  kurulur, ardından `npm start` ile geliştirme sunucusuna bağlanır.

## Derleme profilleri (`eas.json`)

| Profil | Çıktı | Amaç |
|---|---|---|
| `development` | APK, dev client | Geliştirme ve cihaz testi |
| `preview` | APK | İç test dağıtımı |
| `production` | AAB | Google Play (yalnız kabul kapılarından sonra, #212) |

## Android hedefi

- `targetSdkVersion` 36 (Android 16), `compileSdkVersion` 37: Expo SDK 58 kütüphaneleri 37'den düşük
  sürümle derlenmiyor. Google Play, 31 Ağustos 2026'dan
  itibaren yeni uygulama ve güncellemelerde API 36 istiyor:
  [Google Play hedef API şartı](https://support.google.com/googleplay/android-developer/answer/11926878).
- **İzinler:** Yayın sürümü yalnız internet ve titreşim izni ister. Expo şablonunun eklediği eski depolama izinleri
  ve "diğer uygulamaların üzerinde göster" izni `app.json` içindeki `blockedPermissions` ile kaldırılır.
- Uygulama kimliği önerisi `tr.com.playquadro.words`. Mağazaya kaydetmeden önce sahip onayı
  gerekir; Play Console'a bir kez kaydedilen kimlik değiştirilemez.

## İmzalama ve gizli bilgiler

- Keystore, servis hesabı JSON'u ve Play/EAS kimlik bilgileri **asla** repoya girmez; kökteki
  `.gitignore` bu dosya türlerini dışarıda bırakır.
- Üretim imzası için EAS'ın yönettiği kimlik bilgileri ya da repo dışında saklanan bir keystore
  kullanılır. Karar ve erişim sahibe aittir (#211, #222).

## Sürüm notları

- `expo` 58.0.25, `@expo/metro-runtime` 58.0.17, `expo-dev-client` 58.0.20, `expo-localization` 58.0.5, `expo-sqlite` 58.0.17 ve `react-native-worklets` 0.13.0 sabit: projede iki haftadan yeni paket
  sürümü kullanılmaz. `expo install --check` daha yeni bir yama önerirse bu kural gereği
  `package.json` içindeki `expo.install.exclude` ile atlanır; yükseltme ayrı bir PR'da yapılır.
- `@expo/fingerprint`'in kullandığı minimatch için `overrides` ile 11.0.10 (kök projeyle aynı
  güvenlik düzeltmesi).
