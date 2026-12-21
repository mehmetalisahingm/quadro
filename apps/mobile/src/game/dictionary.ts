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
/** Oyunun parça üreticisi. Oyun durumu üreticiyi taşımaz; her createGame ve applyMove aynı üreticiyle çağrılır. */
export const GAME_SOURCE: PieceSource = createWordSource(GAME_WORDS);
