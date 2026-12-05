import { loadDictionaryAsset, type PrefixDictionary } from "@quadro/words-engine";

import testAsset from "../../assets/dictionary/test.tr.json";

/**
 * Oyun sözlüğü. Şimdilik projenin kendi test listesinden derlenmiş dosya
 * (`packages/words-dictionary`, `npm run build:test-dictionary`). Lisanslı sözlük (#204) sahip ve
 * hukuki onaydan sonra aynı biçimde derlenip bu dosyanın yerini alır.
 *
 * Dosya CI'da derleyiciyle birebir karşılaştırılır; burada yine de doğrulanır.
 */
function load(): PrefixDictionary {
  const loaded = loadDictionaryAsset(testAsset);
  if (!loaded.ok) throw new Error(`Sözlük dosyası geçersiz: ${loaded.reason}`);
  return loaded.dictionary;
}

export const GAME_DICTIONARY = load();
