import type { Piece } from "@quadro/words-engine";
import { StyleSheet, Text, View } from "react-native";

import type { Translate } from "../i18n";
import { GOLD } from "../design/tokens";
import type { Palette } from "../theme";

export function pieceSize(piece: Piece): { rows: number; cols: number } {
  return {
    rows: Math.max(...piece.cells.map((c) => c.dr)) + 1,
    cols: Math.max(...piece.cells.map((c) => c.dc)) + 1,
  };
}

/** Okuma sırasındaki harfler ve şekil: ekran okuyucu etiketi için. */
export function describePiece(piece: Piece, t: Translate, slot: number): string {
  const { rows, cols } = pieceSize(piece);
  const letters = piece.cells.map((c) => (c.letter === "*" ? t("joker") : c.gold ? `${c.letter} (${t("gold")})` : c.letter)).join(" ");
  const shape = piece.cells.length === 1 ? t("shapeSingle") : rows === 1 ? t("shapeHorizontal") : cols === 1 ? t("shapeVertical") : t("shapeCorner");
  return t("pieceLabel", { n: slot + 1, letters, shape });
}

type Props = { piece: Piece; cell: number; gap: number; colors: Palette; dimmed?: boolean };

/** Parçayı verilen hücre boyutunda çizer; tepside küçük, sürüklerken tahta boyutunda. */
export function PieceView({ piece, cell, gap, colors, dimmed = false }: Props) {
  const { rows, cols } = pieceSize(piece);
  return (
    <View style={{ width: cols * cell + (cols - 1) * gap, height: rows * cell + (rows - 1) * gap, opacity: dimmed ? 0.35 : 1 }}>
      {piece.cells.map((c, index) => (
        <View
          key={index}
          style={[
            styles.tile,
            {
              left: c.dc * (cell + gap),
              top: c.dr * (cell + gap),
              width: cell,
              height: cell,
              borderRadius: Math.max(4, cell * 0.2),
              backgroundColor: c.gold ? GOLD.tile : colors.tile,
              borderWidth: c.gold ? 2 : 1,
              borderColor: c.gold ? GOLD.edge : colors.tileEdge,
            },
          ]}
        >
          <Text style={[styles.letter, { fontSize: cell * 0.5, color: c.gold ? GOLD.ink : colors.tileInk }]}>{c.letter === "*" ? "?" : c.letter}</Text>
          {/* Yıldız hücreyle orantılı: tepsideki küçük taşta harfin üstüne binmesin. */}
          {c.gold ? (
            <Text style={[styles.star, { fontSize: Math.max(5, cell * 0.26), lineHeight: Math.max(5, cell * 0.26), right: Math.max(1, cell * 0.06), color: GOLD.star }]}>★</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", alignItems: "center", justifyContent: "center" },
  letter: { fontWeight: "700" },
  star: { position: "absolute", top: 1 },
});
