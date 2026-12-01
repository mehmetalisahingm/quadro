/** Kaynak okuyucunun ürettiği ham aday: henüz normalleştirilmemiş, filtrelenmemiş. */
export type Candidate = {
  /** Kaynaktaki yazım (ör. "âşık"). */
  readonly raw: string;
  /** Kelime türü: noun, adj, adv, verb, interj, pron, … (bilinmiyorsa "noun"). */
  readonly pos: string;
  /** Özel ad, kısaltma gibi işaretler. */
  readonly flags: readonly string[];
  /** Kaynaktaki satır numarası (rapor için). */
  readonly line: number;
};
