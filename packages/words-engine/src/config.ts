/**
 * Kurallar ve puanlama ayarları. #205'te "playtest ile ayarlanabilir" denen her şey burada.
 *
 * Varsayımlar (#213 review'unda sahibe soruldu, cevap gelince yalnız buradaki değerler değişir):
 * - V1 Okuma yönü: yalnız soldan sağa ve yukarıdan aşağıya. Ters okuma yok.
 * - V2 Aynı doğrultuda birden fazla aday: birbiriyle çakışmayan kelimelerin hepsi silinir;
 *   çakışanlardan uzun olan, eşitlikte başlangıç koordinatı küçük olan kazanır.
 * - V3 Çoklu kelime bonusu: hamlede n kelime silinirse toplam puan × (1 + comboStep × (n − 1)).
 * - V4 Kelime en az bir eski harf içerir (requireBoardLetter): parça tek başına kelime silemez.
 */
export type Direction = "horizontal" | "vertical";

export type EngineConfig = {
  readonly boardSize: number;
  readonly trayCapacity: number;
  /** Silinmek için gereken en kısa kelime. Sahip kararı (5 Aralık 2026): 3. */
  readonly minWordLength: number;
  readonly directions: readonly Direction[];
  /**
   * Kelime tahtadaki en az bir eski harfi de kullanmalı (V4). Yalnız yeni konan parçadan oluşan kelime
   * ("KAN" parçası) silinmez; oyuncu kelimeyi tahtadaki harflerle kurar. Eski kayıtlarda alan yoktur ve
   * kural kapalı sayılır: süren oyunlar eski kuralla biter.
   */
  readonly requireBoardLetter?: boolean;
  /**
   * Karıştırma gücü (#215): bu uzunlukta ya da daha uzun her kelime bir karıştırma hakkı kazandırır.
   * Hak tepsideki bütün parçaları yeniler; hamle sayılmaz, puan vermez, skoru destekli yapmaz (oyunla
   * kazanılır, satın alınmaz). Eski kayıtlarda alan yoktur: güç kapalı.
   */
  readonly shuffleWordLength?: number;
  /** Aynı anda biriktirilebilecek en çok karıştırma hakkı. */
  readonly maxShuffles?: number;
  /** Parça döndürme (#215): ücretsiz, hamle sayılmaz. Eski kayıtlarda alan yok: kapalı. */
  readonly allowRotation?: boolean;
  /**
   * Altın harf (#215): çekilen parçanın bu olasılıkla bir harfi altın olur; altın harfi içeren kelimenin
   * puanı goldMultiplier ile çarpılır. Eski kayıtlarda alan yok: kapalı.
   */
  readonly goldRate?: number;
  readonly goldMultiplier?: number;
  /** Joker taşı olasılığı (#215): çekilen parça bu olasılıkla tek hücrelik joker olur. Eski kayıtlarda kapalı. */
  readonly jokerRate?: number;
  /** Kelime puanı = lengthFactor × uzunluk². */
  readonly lengthFactor: number;
  /** Çoklu kelime çarpanının adımı (V3). */
  readonly comboStep: number;
};

export const DEFAULT_CONFIG: EngineConfig = {
  boardSize: 7,
  trayCapacity: 3,
  minWordLength: 3,
  directions: ["horizontal", "vertical"],
  requireBoardLetter: true,
  shuffleWordLength: 6,
  maxShuffles: 3,
  allowRotation: true,
  goldRate: 0.1,
  goldMultiplier: 2,
  jokerRate: 0.02,
  lengthFactor: 10,
  comboStep: 0.5,
};

export function resolveConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  const config = { ...DEFAULT_CONFIG, ...overrides };
  if (!Number.isInteger(config.boardSize) || config.boardSize < 4 || config.boardSize > 12) {
    throw new RangeError(`boardSize 4–12 arası bir tam sayı olmalı: ${config.boardSize}`);
  }
  if (!Number.isInteger(config.trayCapacity) || config.trayCapacity < 1 || config.trayCapacity > 5) {
    throw new RangeError(`trayCapacity 1–5 arası bir tam sayı olmalı: ${config.trayCapacity}`);
  }
  if (!Number.isInteger(config.minWordLength) || config.minWordLength < 2 || config.minWordLength > config.boardSize) {
    throw new RangeError(`minWordLength 2 ile boardSize arasında olmalı: ${config.minWordLength}`);
  }
  if (config.directions.length === 0) throw new RangeError("En az bir okuma yönü gerekli.");
  return config;
}
