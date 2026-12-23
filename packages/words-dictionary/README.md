# @quadro/words-dictionary

Quadro Words sözlük derleyicisi (#204). Kaynak kelime listelerini, oyunun yüklediği doğrulanmış ve
belirlenimci sözlük dosyasına çevirir. Normalizasyon ve dosya doğrulaması motordadır
(`@quadro/words-engine`: `normalizeWord`, `loadDictionaryAsset`); derleyici ve oyun aynı kodu kullanır.

## Lisans kapısı

**Lisansı ve dağıtım izni doğrulanmamış hiçbir kaynağın çıktısı repoya ya da uygulamaya girmez.**
Bu tür derlemeler `local/` altına yazılır; klasör `.gitignore`'dadır. Ticari dağıtım için sahip
onayı ve hukuki görüş gerekir (#204, #202). Repoda yalnız projenin kendi yazdığı veriler vardır:

| Dosya | İçerik |
|---|---|
| `data/test-words.tr.txt` | Projenin elle yazdığı 248 yaygın kelime (yalnız geliştirme ve iç test) |
| `data/blocklist.tr.txt` | Editoryal yasak liste (şimdilik boş; içerik editoryal incelemeyle, #216) |
| `fixtures/zemberek-sample.dict` | Zemberek biçimini taklit eden, elle yazılmış örnek satırlar (gerçek veri değil) |

## Kurallar

1. **Normalizasyon:** NFC; Türkçe büyük harf (i→İ, ı→I, noktalı i'nin fazladan U+0307'si atılır);
   şapkalı ünlüler düzleşir (Â→A, Î→İ, Û→U). Sonuç `Intl`'e bağlı değildir, her platformda aynıdır.
2. **Alfabe:** yalnız Türk alfabesinin 29 harfi; boşluk, tire, kesme, rakam, q/w/x içeren madde elenir.
3. **Uzunluk:** 3–7 harf (7×7 tahta; en kısa kelime sahip kararıyla 3). `--min-length` / `--max-length` ile değişir.
4. **Kelime türü:** varsayılan isim, sıfat, zarf. Fiil mastarları (-mak/-mek), ünlem, zamir, bağlaç
   vb. elenir. Fiiller `--pos noun,adj,adv,verb` ile açılabilir; ürün kararı.
5. **Özel ad ve kısaltma** elenir. **Yasak liste** uygulanır.
6. **Çekimli biçimler** (KALEMLER, KARTI) sözlükte yoktur: kaynaklar kök/madde listesidir.
7. **Tekilleştirme ve sıralama:** normalleştirilmiş biçimde tekil, kod noktası sırasında. Çıktıda
   tarih ya da makineye bağlı alan yok: aynı girdi her zaman bayt bayt aynı dosyayı verir.

Çıktı ayrıca harf sıklıklarını (`letterFrequency`, yüzde) taşır; #206 parça üreticisi harf
ekonomisini buradan kurar.

## Kullanım

```bash
npm ci
npm test
npm run build:test-dictionary
```

`build:test-dictionary` mobil uygulamanın test sözlüğünü (`apps/mobile/assets/dictionary/test.tr.json`)
yeniden üretir. Testler repodaki dosyanın güncel olduğunu denetler; listeyi değiştirince bu komutu
çalıştırın.

Lisanslı bir kaynağı yalnız yerelde derlemek için (örnek: Zemberek):

```bash
npx tsx src/cli.ts --source zemberek --input local/master-dictionary.dict \
  --name Zemberek --license "Apache-2.0 (doğrulanmadı)" --revision <commit> \
  --out local/zemberek.tr.json --report local/zemberek.report.json
```

Rapor (`--report`) her red sebebinin sayısını ve örneklerini verir.

## Simülasyon (#206)

Üretici dengesini ölçmek için motorun botlarıyla binlerce oyun oynatır; işi çekirdeklere dağıtır.

```bash
npm run simulate -- --dictionary local/zemberek.tr.json --seeds 10000 \
  --policies random,greedy,builder --sources naive,frequency --out local/sim.json
```

- **Botlar** (`@quadro/words-engine`, `src/sim/policies.ts`):
  - `random`: yasal hamlelerden rastgele biri; dikkatsiz oyuncunun alt sınırı.
  - `greedy` ("makul oyuncu"): en çok puan; eşitlikte tahtada en çok yer bırakan hamle.
  - `builder`: puanın yanında sözlükte bir kelimenin başı olan diziler kurmayı ödüllendirir
    (trie önek araması).
- **Parça kaynakları:** `naive` (şekil eşit, harfler motordaki yaklaşık Türkçe tablo),
  `frequency` (harfler sözlük dosyasının `letterFrequency` alanından, yani gerçek harf ekonomisi) ve
  `word` (oyundaki kelime üreticisi, mobilin `GENERATOR_OPTIONS` ayarıyla; ikisi aynı tutulmalı).
- **Modlar (`--modes`, #215):** `classic` güçler kapalı (döndürme, karıştırma, altın harf, joker yok);
  `abilities` güçler açık ve bot onları kullanır: hiçbir parça sığmazsa döndürür, oyun bitince
  karıştırma hakkı varsa tepsiyi yeniler, jokerin harfini kendi hamle ölçütüyle seçer
  (`random` rastgele). Güçleri yalnız sıkışınca kullandığı için katkılarını olduğundan az gösterebilir;
  sözlüğün tamamını bildiği için gerçek oyuncu ölçüsü değildir. Çıktıya oyun başına döndürme, karıştırma, altınlı
  kelime ve joker sayısı eklenir.
- **Çıktı:** ilk N hamlede (varsayılan 20) doğal oyun sonu oranı (makul bot için hedef < %1),
  hamle ve skor dağılımı, oyun başına kelime, süre. Kurtarma kullanılmaz.
- Botların rastgeleliği oyunun tohumundan türetilir; aynı komut aynı sonucu verir.
- Lisansı doğrulanmamış sözlükle yapılan ölçümlerin çıktısı `local/` altında kalır.
