import { createWordSource, loadDictionaryAsset, type PieceSource, type PrefixDictionary } from "@quadro/words-engine";

import testAsset from "../../assets/dictionary/test.tr.json";

/**
 * Oyun sözlüğü. Şimdilik projenin kendi test listesinden derlenmiş dosya
 * (`packages/words-dictionary`, `npm run build:test-dictionary`). Lisanslı sözlük (#204) sahip ve
 * hukuki onaydan sonra aynı biçimde derlenip bu dosyanın yerini alır.
 *
 * Dosya CI'da derleyiciyle birebir karşılaştırılır; burada yine de doğrulanır.
 */
function load() {
  const loaded = loadDictionaryAsset(testAsset);
  if (!loaded.ok) throw new Error(`Sözlük dosyası geçersiz: ${loaded.reason}`);
  return loaded;
}

const LOADED = load();
export const GAME_DICTIONARY: PrefixDictionary = LOADED.dictionary;
/** Sözlükteki kelimeler: parça üreticisi (#206) bunlardan parça keser ve tahtadaki yarım kelimeleri tamamlar. */
export const GAME_WORDS: readonly string[] = LOADED.asset.words.split("\n").filter(Boolean);
/**
 * Oyunun parça üreticisi. Oyun durumu üreticiyi taşımaz; her createGame ve applyMove aynı üreticiyle çağrılır.
 *
 * Zorluk (Utku'nun 8 Aralık denemesi: "çok kolay, parçalar doğrudan kelime için geliyor"): bariz tamamlama ve
 * eş parça azaldı, parçaların bir kısmı Türkçe harf sıklığıyla rastgele. Temiz (Wordle modeli) kabul sözlüğünde açgözlü bot
 * ortalama ~95 hamle dayanıyor. Kısa (3–4 harfli) kelimeler eklenince 0,45/0,4/0,1 ile ~190 olmuştu (fazla kolay).
 */
export const GENERATOR_OPTIONS = { completeRate: 0.25, partnerRate: 0.25, randomRate: 0.25 } as const;
export const GAME_SOURCE: PieceSource = createWordSource(GAME_WORDS, { ...GENERATOR_OPTIONS, letterWeights: LOADED.asset.letterFrequency });
