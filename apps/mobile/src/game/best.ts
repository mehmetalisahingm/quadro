export type EndlessGame = { readonly score: number; readonly assisted: boolean };

/** Gösterilen Sonsuz rekoru: süren Sonsuz oyunun puanını da sayar; ödüllü destekle oynanan oyun sayılmaz. */
export function endlessBest(recorded: number, game: EndlessGame | null): number {
  return game && !game.assisted ? Math.max(recorded, game.score) : recorded;
}
