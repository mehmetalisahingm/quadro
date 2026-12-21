# Quadro güvenlik taraması — 2026-11-14

> **Durum (2026-11-29):** Bu rapor 14 Kasım taramasının özgün kaydıdır. Bulgular (S-01–S-13) [#191](https://github.com/mehmetalisahingm/quadro/pull/191) ile giderildi; ayrıntılar `docs/SECURITY_REMEDIATION_20261114.md` içinde. Raporun geri kalanı tarama anındaki durumu anlatır.


- **Repo:** `mehmetalisahingm/quadro`, `origin/main` @ `e7a84fd` ("feat: track special mode results in admin (#185)")
- **Çalışma yeri:** ayrı temiz worktree `C:\Users\utkuu\Desktop\quadro-guvenlik`. Ana checkout (`codex/q22-istatistik`, kirli) ile hiçbir şey yapılmadı.
- **Kapsam:** yalnız tarama ve rapor. Kod, config ya da bağımlılık değiştirilmedi. Commit ya da PR yok, `npm audit fix` çalıştırılmadı.
- **Production'a istek atılmadı.** Dinamik testler yalnız `localhost:3917` üzerinde, Supabase anahtarı olmadan çalışan prod build'e yapıldı.
- **Gizli değerler bu rapora yazılmadı.** Gizli bilgi taraması çıktısı yalnız konum, tür ve uzunluk verdi.

---

## Özet

| Önem | Sayı |
|---|---|
| Kritik | 0 |
| Yüksek | 1 (doğrulanamadı: Supabase panelindeki durumuna bağlı) |
| Orta | 5 |
| Düşük | 7 |
| Bilgi | 7 |

**Yayın öncesi mutlaka yapılması gerekenler:**

1. **S-01 (admin yetki kodu).** Supabase panelinde `private.admin_claims` içinde kullanılmamış kod kalıp kalmadığına bakılmalı. Kalanlar iptal edilmeli. `claim_admin` deneme sınırı ve süre sonu almalı ya da tamamen kaldırılmalı.
2. **S-02 (veritabanı farkı).** `docs/database/anonymous_progress_analytics_limits_dashboard.sql` production'da uygulanmış mı, doğrulanmalı ve gerçek bir migration'a taşınmalı. Uygulanmadıysa analitik uç noktası kimlik doğrulamasız ve sınırsız yazar.
3. **S-06 (KVKK).** E-posta ile hesap ve kalıcı ziyaretçi kimliği tutulduğu halde aydınlatma metni yok. Yayından önce eklenmeli.

Kalan Orta bulgular (S-03, S-04, S-05) yayını engellemez ama ilk sürüm sonrası ilk iş olarak planlanmalı.

**Genel tablo iyi:**

- Ağaçta ve geçmişte gerçek sır yok.
- Secret key yalnız sunucu route'larında kullanılıyor.
- Tüm tablolarda RLS açık.
- Oyun sonucu yazımı sunucuda doğrulanıyor.
- Gelecek gün kapısı sunucu tarafında.
- Path traversal ve XSS için açık bulunmadı.
- `npm audit`: 0 açık.

---

## Bulgu tablosu

| ID | Başlık | Önem | Konum | Durum |
|---|---|---|---|---|
| S-01 | `claim_admin`: deneme sınırı ve süre sonu yok; her giriş yapmış kullanıcı çağırabilir | **Yüksek** | `supabase/migrations/202609270004_admin_claim.sql:11-44` | doğrulanamadı (kod doğrulandı; kodların durumu panelde) |
| S-02 | Analitik limitleri ve `admin_analytics_overview` migration dışında | Orta | `docs/database/anonymous_progress_analytics_limits_dashboard.sql`; `supabase/migrations/202609270001_q43_foundation.sql` | doğrulandı (fark); production durumu doğrulanamadı |
| S-03 | `/api/analytics` uygulama katmanında rate limit yok; günlük global kota tek kişiyle tüketilebilir | Orta | `src/app/api/analytics/route.ts:56`; SQL `:48-52` | doğrulandı (kod) |
| S-04 | CSP yok ve oturum token'ları `localStorage`'da | Orta | `next.config.mjs:4-14`; `src/lib/auth/client.ts:85-98` | doğrulandı |
| S-05 | `/api/game-results` için rate limit yok | Orta | `src/app/api/game-results/route.ts:71` | doğrulandı |
| S-06 | Gizlilik / KVKK aydınlatma metni yok | Orta | `src/app/` (sayfa yok) | doğrulandı |
| S-07 | Implicit akışta login CSRF (saldırgan hesabına oturtma) | Düşük | `src/app/auth/callback/page.tsx:20`; `src/lib/auth/client.ts:109-153` | doğrulandı |
| S-08 | Callback sayfası URL fragment'ındaki hata metnini olduğu gibi gösteriyor (içerik sahteciliği) | Düşük | `src/app/auth/callback/page.tsx:13-17,50-52` | doğrulandı |
| S-09 | `ci.yml` içinde `permissions:` bloğu yok | Düşük | `.github/workflows/ci.yml:14` | doğrulandı |
| S-10 | Action'lar SHA ile değil tag ile sabitli | Düşük | tüm workflow'lar | doğrulandı |
| S-11 | Sahipsiz `generate-tutorial-video.yml`: `contents: write`, `@v4`, olmayan dala push | Düşük | `.github/workflows/generate-tutorial-video.yml:3-13,20-23,55` | doğrulandı |
| S-12 | HSTS uygulama tarafından gönderilmiyor | Düşük | `next.config.mjs:6-14` | doğrulanamadı (Vercel ekliyor olabilir) |
| S-13 | `server-only` koruması yok | Düşük | `src/app/api/*/route.ts`, `src/lib/analytics/specialOverview.ts` | doğrulandı |
| S-14 | Bugünün cevapları oyun bitmeden HTML/RSC içinde okunabiliyor | Bilgi | `src/app/play/page.tsx:104,132`; `DailyPuzzleSection.tsx:19` | doğrulandı (tasarım kararı) |
| S-15 | Cevabı bilen herkes kendi hesabına "kusursuz" sonuç yazabilir | Bilgi | `src/app/api/game-results/route.ts` | doğrulandı |
| S-16 | Admin kullanıcılar uç noktası tüm e-postaları döndürüyor | Bilgi | `src/app/api/admin/users/route.ts:33` | doğrulandı (tasarım; S-01'e bağlı) |
| S-17 | `X-Powered-By: Next.js` başlığı açık | Bilgi | `next.config.mjs` | doğrulandı |
| S-18 | `notFound()` sayfaları HTTP 200 dönüyor (streaming) | Bilgi | `src/app/play/page.tsx:93-94` | doğrulandı |
| S-19 | CI'da Playwright lockfile dışında kuruluyor | Bilgi | `.github/workflows/ci.yml` ("Playwright kurulumu" adımı); `generate-tutorial-video.yml:30` | doğrulandı |
| S-20 | `game-results` Origin kontrolü yalnız başlık varsa | Bilgi | `src/app/api/game-results/route.ts:72-73` | doğrulandı (CSRF riski yok, bkz. açıklama) |

---

## Bulgu ayrıntıları

### S-01 — `claim_admin` deneme sınırı yok · **Yüksek** · doğrulanamadı

- **Ne:**
  - `public.claim_admin(p_code)` bir `security definer` fonksiyondur.
  - `authenticated` rolünün tamamına `execute` yetkisi verilmiş (`:43-44`).
  - Kodun SHA-256 özetini `private.admin_claims` içinde arar. Kullanılmamış eşleşme bulursa çağıranı `private.admin_users`'a ekler.
  - Deneme sayacı, süre sonu ve minimum kod uzunluğu yok.
  - Hesap açmak serbest: magic link `create_user: true` (`src/lib/auth/client.ts:254`).
- **Exploit senaryosu:**
  1. Saldırgan kendi e-postasıyla hesap açar.
  2. JWT'si ve herkese açık publishable key ile `POST /rest/v1/rpc/claim_admin` uç noktasına sınırsız sayıda kod dener.
  3. Panelde kullanılmamış ve tahmin edilebilir bir kod varsa admin olur. Örnek: kısa, kelime tabanlı ya da dokümanda/sohbette paylaşılmış bir kod.
  4. Admin olunca `/api/admin/users` üzerinden tüm kullanıcıların e-postalarını, `/api/admin/dashboard` üzerinden tüm analitiği görür.
- **Etki:** yetki yükseltme ve tüm kullanıcıların kişisel verisinin (e-posta) ifşası.
- **Neden doğrulanamadı:** kodların entropisi ve kullanılmamış kod kalıp kalmadığı yalnız Supabase panelinden görülebilir. Kod yüksek entropili (≥128 bit rastgele) ve tek kod zaten kullanılmışsa gerçek risk düşüktür.
- **Düzeltme:**
  1. Panelde `select count(*) from private.admin_claims where used_at is null;` sorgusunu çalıştırın. Sonuç 0 değilse kalan kodları silin.
  2. Tercihen `claim_admin`'i tamamen kaldırın. Admin eklemeyi yalnız SQL editöründen `insert into private.admin_users` ile yapın.
  3. Kalacaksa:
     - `expires_at` sütunu ekleyin.
     - Kullanıcı başına deneme sayacı tutun (ör. 5 başarısız denemede kilit).
     - `char_length(p_code) >= 32` şartı koyun.
- **Efor:** S

### S-02 — Veritabanı şeması ile migration'lar arasında fark · Orta

- **Ne:**
  - `docs/database/anonymous_progress_analytics_limits_dashboard.sql` dosyası `supabase/migrations/` dışında duruyor ve şunları yapıyor:
    - `analytics_events.event_name` check kısıtına `game_progress` ekliyor.
    - `record_analytics_event` fonksiyonunu fail-closed limitlerle yeniden tanımlıyor: günde global 800, ziyaretçi başına 80, 30 dakikada bir `home_view`.
    - `admin_analytics_overview` fonksiyonunu tanımlıyor.
  - İlk migration'daki `record_analytics_event` limitsizdir.
- **Exploit senaryosu:**
  - Production'da bu dosya uygulanmamışsa ya da sonradan migration sıfırlanıp yeniden kurulduysa `record_analytics_event` limitsiz kalır.
  - Kimlik doğrulamasız biri `/api/analytics`'e her istekte yeni bir UUID ile sonsuz kayıt yazdırır.
  - Sonuç: veritabanı şişer, Supabase ücretsiz kota ya da depolama dolar.
- **Etki:** depolama/maliyet DoS'u. Yeni ortam kurulumunda (staging, felaket kurtarma) güvenlik kontrollerinin sessizce eksik kalması.
- **Düzeltme:**
  1. SQL dosyasını tarihli bir migration'a taşıyın (`supabase/migrations/2026111xxxxx_analytics_limits.sql`).
  2. Panelde `pg_get_functiondef('public.record_analytics_event'::regproc)` çıktısının limitleri içerdiğini doğrulayın.
- **Efor:** S

### S-03 — `/api/analytics` rate limit yok; global kota tüketilebilir · Orta

- **Ne:**
  - Route; content-type, boyut, UUID biçimi, olay adı ve alan whitelist'ini düzgün doğruluyor.
  - IP bazlı hız sınırı ya da Origin kontrolü yok.
  - Tek koruma veritabanındaki limitler (S-02).
  - Veritabanındaki **global** günlük 800 kaydı limiti, saldırgana kolay bir hedef veriyor.
- **Exploit senaryosu:** bir betik, her istekte rastgele `visitorId` ile ~800 `home_view` dışı olay gönderir. O günün tüm gerçek analitik verisi düşer, çünkü fonksiyon `return null` ile sessizce reddeder. Oyun etkilenmez.
- **Etki:** analitik verinin bütünlüğü ve kullanılabilirliği. Admin panelindeki sayıların sahte olması.
- **Düzeltme:**
  - Vercel Firewall / WAF rate limit kuralı ekleyin (ör. `/api/*` için IP başına dakikada 30).
  - Ya da route'ta basit bir Origin eşitlik kontrolü yapın.
  - Global limiti, ziyaretçi limitinin üstünde ayrı bir koruma ve alarm olarak tutun.
- **Efor:** S

### S-04 — CSP yok ve oturum token'ları `localStorage`'da · Orta

- **Ne:**
  - `next.config.mjs` yalnız şu başlıkları gönderiyor: nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy. CSP yok. Yorum bunu bilinçli bir erteleme olarak not ediyor (`:4-5`).
  - Supabase access ve refresh token'ları `localStorage["quadro:auth:v1"]` içinde (`client.ts:90`).
  - Admin token'ı da aynı yerde duruyor.
- **Exploit senaryosu:**
  - Gelecekte herhangi bir XSS açığı tek satır JS ile refresh token'ı çalar ve hesabı (admin dahil) kalıcı olarak ele geçirir. Kaynak olarak eklenecek bir 3. parti script, bir bağımlılık zafiyeti ya da içerikte HTML render edilmesi yeterli.
  - Bugün XSS bulunmadı (bkz. temiz alanlar). Bu nedenle önem Orta, savunma derinliği.
- **Etki:** XSS olursa hesap ele geçirme.
- **Düzeltme:**
  1. Nonce'lu CSP. Next 16 middleware/proxy ile `script-src 'self' 'nonce-…'; connect-src 'self' https://<proje>.supabase.co; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`.
  2. Önce `Content-Security-Policy-Report-Only` ile deneyin.
  3. Uzun vadede token'ları httpOnly cookie'ye taşıyın (PKCE + sunucu tarafı callback).
- **Efor:** M

### S-05 — `/api/game-results` rate limit yok · Orta

- **Ne:**
  - Route; Bearer, boyut ve bulmaca doğrulaması yapıyor.
  - Kullanıcı kimliğini her istekte Supabase `/auth/v1/user` ile sunucuda doğruluyor.
  - Hız sınırı yok.
- **Exploit senaryosu:** geçerli hesabı olan biri saniyede yüzlerce istek gönderir. Her istek Supabase Auth'a bir doğrulama çağrısı ve bir insert denemesi yapar. Supabase Auth rate limit'ine takılınca diğer kullanıcıların sonuç kaydı da başarısız olabilir.
- **Etki:** paylaşılan Supabase kotası üzerinden kullanılabilirlik.
- **Düzeltme:** Vercel WAF rate limit kuralı (S-03 ile aynı kural). Ayrıca kullanıcı + bulmaca başına tekil kısıt zaten varsa yanıtı erken kesmek.
- **Efor:** S

### S-06 — Gizlilik / KVKK aydınlatma metni yok · Orta

- **Ne:**
  - Uygulama e-posta ile hesap açıyor ve e-postayı admin panelinde listeliyor.
  - `localStorage` içinde kalıcı bir ziyaretçi UUID'si tutup olaylarla birlikte sunucuya yazıyor (`src/lib/analytics/remote.ts:29`).
  - `src/app/` altında gizlilik, KVKK ya da çerez sayfası yok; kodda "gizlilik/kvkk/privacy" geçen bir arayüz metni bulunamadı.
  - Olumlu taraf: IP ve User-Agent saklanmıyor. Sunucu logları yalnız HTTP durumu ve olay adı yazıyor.
- **Exploit senaryosu:** teknik exploit değil. Yasal uyumsuzluk: KVKK md. 10 aydınlatma yükümlülüğü.
- **Etki:** hukuki ve itibar riski.
- **Düzeltme:** kısa bir `/gizlilik` sayfası. İçeriği: hangi veri, neden, ne kadar süre, kimle paylaşılıyor (Supabase, Vercel), silme talebi nasıl yapılır. Login sayfasından ve footer'dan link verin.
- **Efor:** S

### S-07 — Implicit akışta login CSRF · Düşük

- **Ne:** callback, URL fragment'ındaki `access_token`/`refresh_token` değerlerini kim üretmiş olursa olsun kabul ediyor. Token'ın geçerli olduğu `/auth/v1/user` ile doğrulanıyor ama kime ait olduğu sorulmuyor.
- **Exploit senaryosu:**
  1. Saldırgan kendi hesabının token'larıyla `https://<site>/auth/callback#access_token=…&refresh_token=…` linki hazırlar ve kurbana gönderir.
  2. Kurban fark etmeden saldırganın hesabıyla oturum açar.
  3. Oynadığı sonuçlar saldırganın hesabına yazılır. E-posta değiştirme gibi bir akış eklenirse etki büyür.
- **Etki:** düşük. Kurbanın verisi saldırgana gitmez, yalnız oyun sonuçları.
- **Düzeltme:** PKCE akışına geçin (`code_challenge` + sunucu tarafı `exchangeCodeForSession`), ya da en azından giriş öncesi `sessionStorage`'a bir `state` yazıp callback'te kontrol edin.
- **Efor:** M

### S-08 — Callback hata metni içerik sahteciliği · Düşük

- **Ne:** `#error_description=` değeri sayfada doğrudan kırmızı uyarı olarak gösteriliyor. React metin olarak render ettiği için XSS yok.
- **Exploit senaryosu:** `…/auth/callback#error_description=Hesabınız askıya alındı. Destek için evil.example'a gidin` linki, Quadro alan adında resmi görünen bir oltalama mesajı üretir.
- **Düzeltme:** hata kodunu bilinen bir listeye eşleyip sabit Türkçe mesaj gösterin. Ham metni göstermeyin.
- **Efor:** S

### S-09 — `ci.yml` içinde `permissions:` yok · Düşük

- **Ne:** `GITHUB_TOKEN` yetkisi repo varsayılanına bağlı. Eski repolarda varsayılan read/write.
- **Senaryo:** bir bağımlılık ya da action ele geçirilirse CI içinden repoya yazabilir (push, release, etiket).
- **Düzeltme:** üst seviyeye `permissions: { contents: read }` ekleyin. Repo ayarında "Read repository contents" varsayılanını seçin.
- **Efor:** S

### S-10 — Action'lar tag ile sabitli · Düşük

- **Ne:** `actions/checkout@v7.0.1`, `actions/setup-node@v7.0.0`, `actions/upload-artifact@v7.0.1` ve `@v4` kullanılıyor. Tag'ler değiştirilebilir. Hepsi GitHub'ın kendi action'ları, bu yüzden risk düşük.
- **Düzeltme:** tam commit SHA ile sabitleyip yorumda sürümü tutun. Dependabot `github-actions` güncellemesini açın.
- **Efor:** S

### S-11 — Sahipsiz video workflow'u · Düşük

- **Ne:**
  - `generate-tutorial-video.yml` `contents: write` ve `persist-credentials: true` ile çalışıyor, eski `@v4` action'larını kullanıyor.
  - Tetikleyici dal (`feat/quadro-gameplay-video-and-daily-stock-20261016`) origin'de artık yok (`git ls-remote` boş döndü).
  - Hâlâ `workflow_dispatch` ile çalıştırılabilir ve o dalı yeniden oluşturup push eder.
- **Düzeltme:** workflow'u silin ya da `workflow_dispatch` ile sınırlayıp yazma yetkisini kaldırın.
- **Efor:** S

### S-12 — HSTS · Düşük · doğrulanamadı

- **Ne:** uygulama `Strict-Transport-Security` göndermiyor (localhost yanıtında yok). Vercel kendi alan adlarında HSTS ekler, ancak özel alan adında durum panelden ya da canlı yanıttan kontrol edilmeli. Kural gereği canlıya istek atılmadı.
- **Düzeltme:** `next.config.mjs` başlıklarına `max-age=63072000; includeSubDomains; preload` ekleyin.
- **Efor:** S

### S-13 — `server-only` koruması yok · Düşük

- **Ne:**
  - `SUPABASE_SECRET_KEY` okuyan modüllerde `import "server-only"` yok.
  - Bugün sızıntı yok: build çıktısında ilgili adlar ve `sb_secret_` deseni geçmiyor, Next de `NEXT_PUBLIC_` olmayan env'i zaten istemciye koymuyor.
  - Ama `specialOverview.ts` gibi bir `lib` modülü yanlışlıkla bir client component'ten import edilirse derleme bunu yakalamaz.
- **Düzeltme:** secret key kullanan `lib` modüllerine `import "server-only";` ekleyin.
- **Efor:** S

### S-14 — Cevaplar oyun bitmeden okunabiliyor · Bilgi (tasarım kararı)

- **Ne:**
  - Oyun motoru istemcide çalıştığı için `/play` HTML'i, bugünün bulmacasının 4 grup etiketini ve 16 kelimesinin hangi gruba ait olduğunu içeriyor.
  - Localhost testinde bugünün (2026-11-14, yedek `easy-1`) 4/4 etiketi ve 16/16 kelimesi HTML'de bulundu.
  - Yayınlanmamış ya da gelecek gün içeriği sızmıyor (bkz. temiz alanlar).
- **Değerlendirme:**
  - Liderlik tablosu ya da ödül yok, bu yüzden hile yalnız kişinin kendisini etkiler.
  - İleride sıralama eklenirse doğrulama sunucuya taşınmalı: kelime → grup eşleşmesi istemciye gönderilmez, her tahmin API ile kontrol edilir.
- **Efor:** L (yalnız sıralama eklenirse)

### S-15 — Sahte "kusursuz" sonuç · Bilgi

- **Ne:** sunucu, gönderilen snapshot'ın kurallara uygun bir bitmiş oyun olduğunu doğruluyor. Cevapları bilen biri (S-14) 0 hatalı galibiyet yazabilir. Etki yalnız kendi istatistiği, `localStorage` serisi de zaten istemci tarafında. S-14 ile aynı not geçerli.

### S-16 — Admin e-posta listesi · Bilgi

- **Ne:** `/api/admin/users` admin'e tüm kullanıcıların e-postasını ve onay durumunu döndürüyor. Yetki kontrolü sunucuda ve doğru. Asıl risk S-01 üzerinden admin olunması.
- **Öneri:** e-postayı maskeli göstermek (`u***@gmail.com`).

### S-17, S-18, S-19, S-20 — Bilgi

- **S-17:** `X-Powered-By: Next.js` açık. `poweredByHeader: false` ile kapatılabilir.
- **S-18:** `?day=2099-01-01` ve `?day=../../etc/passwd` istekleri doğru şekilde not-found UI'ı ve `noindex` döndürüyor, ama streaming nedeniyle HTTP 200 ile. Güvenlik açığı değil, SEO/izleme notu.
- **S-19:** CI'da `@playwright/test@1.63.0` lockfile dışında, ama sabit sürüm ve `--ignore-scripts` ile kuruluyor. Tarayıcı ikilileri `npx playwright install` ile iniyor. Kabul edilebilir.
- **S-20:** `game-results` Origin başlığı yoksa kontrolü atlıyor. Kimlik doğrulama cookie ile değil, `localStorage`'daki Bearer token ile yapıldığı için tarayıcı başka siteden bu token'ı ekleyemez. CSRF riski yok.

---

## Temiz alanlar (kod okunarak doğrulandı)

**Gizli bilgiler**

- Tüm ağaç ve tüm git geçmişi (`git log --all -p`) JWT, `sb_secret_`, GitHub/AWS/Google/Slack/Vercel token'ı, özel anahtar ve parolalı Postgres URL'si için tarandı.
- Tek eşleşme `docs/SUPABASE.md:20` oldu; bu bir yer tutucu (`sb_secret_...`).
- Geçmişte hiç `.env` dosyası commit edilmemiş.
- `.gitignore:17-19` `.env*` dosyalarını hariç tutuyor; `.env.example` boş değerli.

**Secret key ve bundle**

- `SUPABASE_SECRET_KEY` yalnız 4 sunucu route'unda (`api/analytics`, `api/game-results`, `api/admin/dashboard`, `api/admin/users`) ve `src/lib/analytics/specialOverview.ts` içinde kullanılıyor.
- Build çıktısı `.next/static` altında `SUPABASE_SECRET_KEY`, `sb_secret_` ya da `service_role` geçmiyor.
- İstemciye giden `NEXT_PUBLIC_*` değerleri yalnız Supabase URL'si, publishable key ve site URL'si. Üçü de herkese açık olacak şekilde tasarlanmış.
- Production source map yok (`.next/static` içinde `.map` dosyası bulunmadı).

**Bağımlılıklar**

- `npm audit --omit=dev` ve tam `npm audit`: 0 açık.
- Lockfile v3, 517 paket; hepsinde `integrity` var, hepsi `registry.npmjs.org`'dan.
- Install script'i olan paketler yalnız `fsevents` (macOS, opsiyonel) ve `unrs-resolver` (eslint çözücüsü, bilinen paket). Typosquat şüphesi yok.
- Runtime bağımlılığı yalnız `next`, `react`, `react-dom`; sürümleri sabit.

**Supabase RLS ve yetki**

- `profiles`, `visitors`, `analytics_events` ve `game_results` tablolarında RLS açık.
- `profiles` ve `game_results` için yalnız kendi satırını görme politikası var.
- `visitors` ve `analytics_events` üzerinde `anon` ve `authenticated` yetkileri kaldırılmış.
- `game_results` üzerinde istemciden insert/update/delete yetkileri kaldırılmış (`202611060001`); tüm yazım sunucu doğrulamalı.
- Security definer fonksiyonlarda `search_path = ''` var.
- `admin_dashboard_snapshot` ve `admin_analytics_overview` yalnız `service_role` tarafından çağrılabiliyor.

**API ve kimlik**

- Kullanıcı kimliği istemciden alınmıyor; her istekte Supabase'den doğrulanıyor.
- IDOR yok: admin route'ları önce `current_user_is_admin`'i kullanıcının JWT'siyle çağırıyor, ancak sonra secret key ile okuyor.
- Hata yanıtları kısa kodlardan oluşuyor (`unauthorized`, `invalid_json`); stack trace dönmüyor.
- Yanlış HTTP metotları 405 dönüyor.
- `challenge-puzzle`, `slot` ve `run` parametrelerini sınırlıyor ve geleceği reddediyor.

**Yol ve parametre girdileri**

- `mode` whitelist ile; `difficulty`, `level` ve `board` tamsayı ve aralık kontrolüyle; `day` katı `YYYY-MM-DD` ve takvim kontrolüyle doğrulanıyor.
- Dosya yolları sabit dizin ve doğrulanmış ad ile kuruluyor.
- Localhost denemesi: `../../etc/passwd` ve `..%2F1` not-found ya da 404 ile sonuçlandı. Path traversal yok.
- SSRF yok: tüm `fetch` hedefleri env'deki sabit Supabase URL'si.
- SQL injection yok: yalnız PostgREST RPC çağrılıyor, parametreler JSON gövdede.
- Prototype pollution yok: `__proto__` gövdesi reddediliyor, alanlar whitelist ile kopyalanıyor.

**İçerik sızıntısı**

- `npm run check:bundle` başarılı ("istemci paketinde günlük içerik yok").
- `src/content/puzzles` altındaki 48 dosyanın tamamı `draft`, gelecek tarihli yayın yok.
- `.next/static` ve `.next/server/app` altındaki 332 dosyada gelecek gün içeriği bulunmadı.
- `includeDrafts` hiçbir route'ta `true` değil.
- `?day=` gelecek kapısı sunucu tarafında: `src/app/play/page.tsx:93-94` → `notFound()`. Localhost'ta `2099-01-01` için doğrulandı.

**İstemci**

- Tek `dangerouslySetInnerHTML` statik JSON-LD için ve `<` kaçışlı (`src/app/page.tsx:79`).
- `target="_blank"` ya da `window.open` yok; `eval` ya da `new Function` yok.
- Paylaşım metni panoya düz metin olarak gidiyor.
- `localStorage` okumaları şemayla doğrulanıyor; bozuk veri sessizce yok sayılıyor. Örnekler: `parseStoredRecord`, `safeStoredSession`, `ChallengeGame.readGame`.
- 3. parti script yok.

**Başlıklar ve CI**

- Başlıklar: `X-Frame-Options: DENY`, nosniff, Referrer-Policy ve Permissions-Policy tüm yollarda gönderiliyor (localhost yanıtıyla doğrulandı).
- CI'da `pull_request_target` yok ve workflow'larda hiç secret kullanılmıyor.
- `live-acceptance` girdisi `run:` içinde değil, `env` ile geçiyor; script injection yok.
- CODEOWNERS tüm yolları kapsıyor.

---

## Taranamayanlar ve kimin bakması gerektiği

| Konu | Nerede | Kim |
|---|---|---|
| `private.admin_claims` içinde kullanılmamış kod var mı, kodların entropisi (S-01) | Supabase SQL Editor | Utku |
| `record_analytics_event` production tanımı limitli mi, `admin_analytics_overview` var mı (S-02) | Supabase SQL Editor: `pg_get_functiondef` | Utku |
| Auth ayarları: Site URL, izinli Redirect URL listesi (joker yok mu), e-posta OTP rate limit, kayıt açık mı | Supabase → Authentication → URL Configuration / Rate Limits | Utku |
| Secret key'in kimde olduğu ve yakın zamanda rotate edilip edilmediği | Supabase → API Keys | Utku |
| Production, Preview ve Development env ayrımı: Preview'da production secret key var mı | Vercel → Settings → Environment Variables | Mehmet (Vercel sahibi) |
| Özel alan adında HSTS, Vercel Firewall / rate limit kuralları (S-03, S-05, S-12) | Vercel → Firewall / canlı başlıklar | Mehmet |
| Branch protection: main'e doğrudan push kapalı mı, "Require review from Code Owners", force-push kapalı mı | GitHub → Settings → Branches | Mehmet (repo sahibi) |
| Varsayılan `GITHUB_TOKEN` yetkisi (S-09) | GitHub → Settings → Actions → General | Mehmet |
| Supabase yedekleme ve PITR durumu | Supabase → Database → Backups | Utku |

---

## Çalıştırılan komutlar ve sonuçları

| Komut | Sonuç |
|---|---|
| `git remote -v`, `git status`, `git rev-list` (ana checkout) | Ana checkout kirli ve 71 commit geride → durduruldu. Kullanıcı onayıyla ayrı worktree açıldı. |
| `git worktree add ../quadro-guvenlik origin/main` | `e7a84fd`, temiz ağaç |
| `node secret-scan.mjs <repo> tree` / `history` (scratchpad'te, değer yazdırmaz) | ağaç: 1 eşleşme (yer tutucu); geçmiş: gerçek sır yok |
| `npm audit --omit=dev --json` | 0 açık |
| `npm audit --json` | 0 açık |
| lockfile `integrity`, registry ve install script analizi (`node -e`) | 517 paket, eksik integrity yok, tek registry, 2 bilinen install script |
| `npm ci` | başarılı; npm install script'leri onay bekletti, çalıştırılmadı |
| `npm run build` | başarılı |
| `npm run check:bundle` | "Denetim başarılı: istemci paketinde günlük içerik yok" (299 gün, 34 statik dosya, 65 sayfa) |
| `.next` içinde secret adı, `sb_secret_` ve `service_role` grep'i; `.map` araması | bulgu yok |
| `.next/static` ve `.next/server/app` içinde gelecek gün etiket araması | gelecek tarihli içerik yok (tüm günlükler draft) |
| `next start -p 3917` (localhost, Supabase env'siz) + `curl` denemeleri | başlıklar doğrulandı; `?day=` gelecek ve traversal → not-found; `board`/`level` sınır dışı → 404; `challenge-puzzle?slot=99` → 400; admin → 503 (yapılandırma yok); `game-results` `__proto__` → 401; `analytics` bozuk JSON → 400; PUT → 405 |
| Bugünün `/play` HTML'inde cevap araması | 4/4 etiket, 16/16 kelime mevcut (S-14) |
| `git ls-remote --heads origin feat/quadro-gameplay-video-…` | dal yok (S-11) |
| `.github/workflows/*.yml` incelemesi | S-09, S-10, S-11; `pull_request_target` ve secret kullanımı yok |
| `git status` (worktree, tarama sonrası) | yalnız bu rapor dosyası eklendi; başka değişiklik yok |
