import { isJokerPiece, TURKISH_ALPHABET, type Piece } from "@quadro/words-engine";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
  type ColorSchemeName,
} from "react-native";
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from "react-native-gesture-handler";
import Animated, {
  FadeInUp,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomOut,
  type SharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { GOLD, radius, space, TOUCH_MIN } from "../design/tokens";
import { createTranslator, LOCALE_PREFERENCES, resolveLocale, type LocalePreference, type MessageKey, type Translate } from "../i18n";
import { deviceLanguage } from "../i18n/device";
import { shareMessage } from "../i18n/share";
import type { Metric, Period } from "../progress/missions";
import type { MissionStatus, Mode } from "../progress/progress";
import type { ProgressSummary } from "../progress/session";
import { palette, type Palette } from "../theme";
import { backAction, type Panel } from "./back";
import { describePiece, pieceSize, PieceView } from "./PieceView";
import { useWordsGame } from "./useWordsGame";

type ViewType = ComponentRef<typeof View>;

const GAP = 4;
const TRAY_GAP = 8;
const RETURN_MS = 180;

type Hover = { slot: number; row: number; col: number } | null;

/**
 * Ölçüler: 7 hücre ekran genişliğine ve tepsiyle birlikte yüksekliğe sığmalı; tablette sınırlı.
 * Tepside üç yuva yan yana, her biri en geniş parçayı (4 hücre) taşıyabilmeli.
 */
function useLayout(boardSize: number) {
  const { width, height } = useWindowDimensions();
  const available = Math.min(width, 520) - 32;
  const byWidth = (available - GAP * (boardSize - 1)) / boardSize;
  const byHeight = (height - 330 - GAP * (boardSize - 1)) / boardSize;
  const cell = Math.max(28, Math.floor(Math.min(byWidth, byHeight, 64)));
  const slot = Math.floor((available - TRAY_GAP * 2) / 3);
  const trayGap = 3;
  const trayCell = Math.max(14, Math.floor(Math.min(cell * 0.62, (slot - 16 - trayGap * 3) / 4)));
  return { cell, slot, trayCell, trayGap };
}

export function GameScreen() {
  const scheme = useColorScheme();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { mode, state, meta, best, records, settings, progress, notice, shortWord, lastMove, tryPlace, restart, updateSettings, eraseAll, shuffleTray, rotateSlot, claim, chooseTheme, switchMode, canPlaceAt } =
    useWordsGame();
  const canRotate = state.config.allowRotation === true;
  const shuffles = state.shuffles ?? 0;
  const goldKeys = new Set(state.gold ?? []);
  const colors = palette(scheme, progress.theme);
  const size = state.config.boardSize;
  const { cell, slot: slotSize, trayCell, trayGap } = useLayout(size);
  const step = cell + GAP;

  const [selected, setSelected] = useState<number | null>(null);
  /** Joker taşı konulacak yer: harf seçilene kadar bekler (#215). */
  const [jokerChoice, setPendingJoker] = useState<{ slot: number; row: number; col: number; piece: Piece } | null>(null);
  // Seçim, açıldığı taşa bağlıdır: mod değişir, tepsi karışır ya da yer dolarsa düşer; harf başka oyuna gitmez.
  const pendingJoker = jokerChoice && state.tray[jokerChoice.slot] === jokerChoice.piece && canPlaceAt(jokerChoice.slot, jokerChoice.row, jokerChoice.col) ? jokerChoice : null;
  const [hover, setHover] = useState<Hover>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel>("closed");
  const onBack = backAction(panel, pendingJoker !== null);
  useEffect(() => {
    // Yalnız kapatılacak bir katman varken dinlenir; yoksa geri tuşu sistemde kalır.
    if (Platform.OS !== "android" || onBack === "exit") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (onBack === "cancel-joker") setPendingJoker(null);
      else setPanel(onBack === "open-settings" ? "open" : "closed");
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
  const haptics = settings.haptics;
  const t = createTranslator(resolveLocale(settings.locale, deviceLanguage()));
  const nextLocale = (current: LocalePreference): LocalePreference =>
    LOCALE_PREFERENCES[(LOCALE_PREFERENCES.indexOf(current) + 1) % LOCALE_PREFERENCES.length]!;
  const localeName = (value: LocalePreference) =>
    value === "system" ? t("languageSystem") : value === "tr" ? t("languageTr") : t("languageEn");
  const tutorial = !settings.tutorialSeen;
  const dismissTutorial = () => {
    if (!settings.tutorialSeen) updateSettings({ tutorialSeen: true });
  };
  const [flashDoneId, setFlashDoneId] = useState(0);

  // Sürükleme: önizlemenin sol üst köşesi (pencere koordinatı) UI thread'de tutulur.
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragging = useSharedValue(0);
  const boardX = useSharedValue(0);
  const boardY = useSharedValue(0);
  const lastRow = useSharedValue(-99);
  const lastCol = useSharedValue(-99);
  const boardRef = useRef<ViewType>(null);
  const slotRefs = useRef<(ViewType | null)[]>([]);
  const origins = useRef<{ x: number; y: number; width: number; height: number }[]>([]);
  const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const measureBoard = useCallback(() => {
    boardRef.current?.measureInWindow((x, y) => {
      boardX.set(x);
      boardY.set(y);
    });
  }, [boardX, boardY]);

  const buzz = useCallback(
    (kind: "place" | "clear" | "fail") => {
      if (!haptics) return;
      try {
        if (kind === "clear") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else if (kind === "fail") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        // Titreşim desteklenmeyen platformda (web) sessizce atlanır.
      }
    },
    [haptics],
  );

  const place = (slot: number, row: number, col: number, letter?: string): boolean => {
    const piece = state.tray[slot];
    if (piece && isJokerPiece(piece) && !letter) {
      // Harf seçilmeden joker konmaz: seçim ekranı açılır; vazgeçilirse taş tepside kalır.
      setPendingJoker({ slot, row, col, piece });
      return true;
    }
    const result = tryPlace(slot, row, col, letter);
    if (!result) return false;
    setSelected(null);
    dismissTutorial();
    buzz(result.words.length > 0 ? "clear" : "place");
    if (result.words.length > 0) {
      AccessibilityInfo.announceForAccessibility(t("announceCleared", { words: result.words.map((w) => w.word).join(", "), points: result.points }));
    }
    if (result.over) AccessibilityInfo.announceForAccessibility(t("announceOver"));
    return true;
  };

  // Sürükleme olayları UI thread'den gelir; en güncel duruma ref üzerinden erişilir.
  const handlers = useRef({ place, canPlaceAt, tray: state.tray });
  useEffect(() => {
    handlers.current = { place, canPlaceAt, tray: state.tray };
  });

  const onDragStart = (slot: number) => {
    setDragSlot(slot);
    setSelected(null);
    measureBoard();
    if (returnTimer.current) clearTimeout(returnTimer.current);
    slotRefs.current[slot]?.measureInWindow((x, y, width, height) => {
      origins.current[slot] = { x, y, width, height };
    });
  };

  const onHover = useCallback((slot: number, row: number, col: number) => setHover({ slot, row, col }), []);

  const finishDrag = useCallback(() => {
    dragging.set(0);
    setDragSlot(null);
    setHover(null);
    lastRow.set(-99);
    lastCol.set(-99);
  }, [dragging, lastRow, lastCol]);

  const onDrop = useCallback(
    (slot: number, row: number, col: number) => {
      if (handlers.current.canPlaceAt(slot, row, col) && handlers.current.place(slot, row, col)) {
        finishDrag();
        return;
      }
      // Geçersiz bırakma: parça tepsideki yerine geri döner (azaltılmış harekette anında).
      const origin = origins.current[slot];
      if (!origin || reduceMotion) {
        finishDrag();
        return;
      }
      setHover(null);
      // Hedef: parçanın tepsideki yuvanın ortasına dönmesi.
      const piece = handlers.current.tray[slot];
      const dims = piece ? pieceSize(piece) : { rows: 1, cols: 1 };
      const targetX = origin.x + origin.width / 2 - (dims.cols * step - GAP) / 2;
      const targetY = origin.y + origin.height / 2 - (dims.rows * step - GAP) / 2;
      dragX.set(withTiming(targetX, { duration: RETURN_MS }));
      dragY.set(withTiming(targetY, { duration: RETURN_MS }));
      // Durumu animasyon callback'ine bağlamıyoruz: kare atlanan ya da arka plandaki
      // görünümde callback gecikse bile sürükleme durumu süre dolunca kesin sıfırlanır.
      returnTimer.current = setTimeout(finishDrag, RETURN_MS + 20);
    },
    [dragX, dragY, finishDrag, reduceMotion, step],
  );

  useEffect(
    () => () => {
      if (returnTimer.current) clearTimeout(returnTimer.current);
    },
    [],
  );

  // Tetiklenen temizlik animasyonu: silinen harfler kısa süre görünür, sonra küçülerek kaybolur.
  useEffect(() => {
    if (!lastMove || lastMove.clearedLetters.length === 0) return;
    const timer = setTimeout(() => setFlashDoneId(lastMove.id), 380);
    return () => clearTimeout(timer);
  }, [lastMove]);
  const flash = lastMove && lastMove.id !== flashDoneId ? lastMove : null;

  const dragPiece: Piece | undefined = dragSlot === null ? undefined : state.tray[dragSlot];
  const previewStyle = useAnimatedStyle(() => ({
    opacity: dragging.get(),
    transform: [{ translateX: dragX.get() }, { translateY: dragY.get() }],
  }));

  const ghostKeys = new Set<string>();
  const ghostSlot = hover?.slot ?? selected;
  if (hover && canPlaceAt(hover.slot, hover.row, hover.col)) {
    const piece = state.tray[hover.slot];
    piece?.cells.forEach((c) => ghostKeys.add(`${hover.row + c.dr}:${hover.col + c.dc}`));
  }
  const ghostLetters = new Map<string, string>();
  if (hover && ghostKeys.size > 0) {
    state.tray[hover.slot]?.cells.forEach((c) => ghostLetters.set(`${hover.row + c.dr}:${hover.col + c.dc}`, c.letter));
  }

  const flashKeys = new Map((flash?.clearedLetters ?? []).map((p) => [`${p.row}:${p.col}`, p.letter]));
  const lastWords = lastMove?.result.words ?? [];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.brand, { color: colors.ink }]}>{t("brand")}</Text>
          <Text style={[styles.small, { color: colors.muted }]}>{t(mode === "endless" ? "bestLabel" : "bestEndlessLabel", { best })}</Text>
        </View>
        <View style={styles.scoreBox} accessibilityLabel={t("scoreLabel", { score: state.score })}>
          <Text style={[styles.score, { color: colors.ink }]}>{state.score}</Text>
          {lastMove && lastMove.result.points > 0 ? (
            <Animated.Text key={lastMove.id} entering={FadeInUp.duration(220)} exiting={FadeOut} style={[styles.gain, { color: colors.accent }]}>
              +{lastMove.result.points}
              {lastWords.length > 1 ? ` · ${t("gainWords", { count: lastWords.length })}` : ""}
            </Animated.Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => setPanel((value) => (value === "closed" ? "open" : "closed"))}
          accessibilityRole="button"
          accessibilityState={{ expanded: panel !== "closed" }}
          style={[styles.toggle, { borderColor: colors.line }]}
          hitSlop={8}
        >
          <Text style={[styles.small, { color: colors.ink }]}>
            {progress.claimable > 0 ? t("settingsBadge", { count: progress.claimable }) : t("settings")}
          </Text>
        </Pressable>
      </View>

      <View style={styles.modes} accessibilityRole="tablist" accessibilityLabel={t("modes")}>
        {MODES.map(({ id, label }) => {
          const active = id === mode;
          const done = id === "daily" && progress.dailyDone;
          return (
            <Pressable
              key={id}
              onPress={() => {
                setSelected(null);
                switchMode(id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={done ? t("modeDone", { mode: t(label) }) : t(label)}
              style={[styles.modeChip, { borderColor: active ? colors.ink : colors.line, backgroundColor: active ? colors.ink : "transparent" }]}
            >
              <Text style={[styles.small, { color: active ? colors.canvas : colors.ink, fontWeight: active ? "700" : "400" }]}>
                {t(label)}
                {done ? " ✓" : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!notice && lastWords.length === 0 && state.moveCount === 0 && mode !== "endless" ? (
        <Text style={[styles.hint, { color: colors.muted }]}>{t(mode === "daily" ? "modeHintDaily" : "modeHintWeekly")}</Text>
      ) : (
        <Text style={[styles.words, { color: colors.accent }]} accessibilityLiveRegion="polite">
          {(notice ? t(notice) : null) ??
            (shortWord ? t("noticeShortWord", { word: shortWord, min: state.config.minWordLength }) : null) ??
            (lastWords.length > 0 ? lastWords.map((w) => w.word).join(" · ") + (lastWords.some((w) => w.gold) ? ` · ${t("goldWord")}` : "") : " ")}
        </Text>
      )}

      <View ref={boardRef} onLayout={measureBoard} style={[styles.board, { gap: GAP }]} accessibilityLabel={t("boardLabel", { size })}>
        {state.board.map((row, r) => (
          <View key={r} style={[styles.row, { gap: GAP }]}>
            {row.map((letter, c) => {
              const key = `${r}:${c}`;
              const ghost = ghostKeys.has(key);
              const placeable = selected !== null && canPlaceAt(selected, r, c);
              const gold = goldKeys.has(key) && letter !== null;
              return (
                <Pressable
                  key={c}
                  onPress={() => (selected !== null ? (place(selected, r, c) ? undefined : buzz("fail")) : undefined)}
                  accessibilityLabel={`${t("cellLabel", { row: r + 1, col: c + 1, content: letter ? (gold ? `${letter} (${t("gold")})` : letter) : t("cellEmpty") })}${placeable ? t("cellPlaceable") : ""}`}
                  style={[
                    styles.cell,
                    {
                      width: cell,
                      height: cell,
                      borderRadius: Math.max(4, cell * 0.2),
                      backgroundColor: gold ? GOLD.tile : letter ? colors.tile : ghost ? colors.ghost : colors.surface,
                      borderColor: placeable || ghost ? colors.accent : gold ? GOLD.edge : letter ? colors.tileEdge : colors.cellLine,
                      borderWidth: placeable || ghost ? 2 : 1,
                      borderStyle: ghost && !placeable ? "dashed" : "solid",
                    },
                  ]}
                >
                  <Text style={[styles.cellLetter, { fontSize: cell * 0.5, color: gold ? GOLD.ink : letter ? colors.tileInk : colors.ink }]}>
                    {letter ?? (ghost ? ghostLetters.get(key) : "")}
                  </Text>
                  {gold ? <Text style={[styles.goldStar, { fontSize: Math.max(8, cell * 0.22), color: GOLD.star }]}>★</Text> : null}
                  {flashKeys.has(key) ? (
                    <Animated.View exiting={ZoomOut.duration(240)} style={[StyleSheet.absoluteFill, styles.flash, { backgroundColor: colors.clear, borderRadius: Math.max(4, cell * 0.2) }]}>
                      <Text style={[styles.cellLetter, { fontSize: cell * 0.5, color: colors.tileInk }]}>{flashKeys.get(key)}</Text>
                    </Animated.View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.tray}>
        {state.tray.map((piece, slot) => (
          <TraySlot
            key={piece.id}
            piece={piece}
            slot={slot}
            cell={cell}
            slotSize={slotSize}
            trayCell={trayCell}
            trayGap={trayGap}
            colors={colors}
            t={t}
            selected={selected === slot}
            hidden={dragSlot === slot}
            ghostSlot={ghostSlot}
            setRef={(view) => {
              slotRefs.current[slot] = view;
            }}
            onSelect={() => setSelected((current) => (current === slot ? null : slot))}
            drag={{ dragX, dragY, dragging, boardX, boardY, lastRow, lastCol, step, onDragStart, onHover, onDrop, finishDrag }}
          />
        ))}
      </View>

      {(canRotate && selected !== null && !state.over) || (shuffles > 0 && !state.over) ? (
        <View style={styles.trayActions}>
          {canRotate && selected !== null && !state.over ? (
            <Pressable
              onPress={() => rotateSlot(selected)}
              accessibilityRole="button"
              accessibilityHint={t("rotateHint")}
              style={[styles.button, styles.outline, { borderColor: colors.ink }]}
            >
              <Text style={[styles.buttonText, { color: colors.ink }]}>{t("rotate")}</Text>
            </Pressable>
          ) : null}
          {shuffles > 0 && !state.over ? (
        <Pressable
          onPress={() => {
            setSelected(null);
            shuffleTray();
          }}
          accessibilityRole="button"
          accessibilityHint={t("shuffleHint")}
          style={[styles.button, styles.outline, styles.shuffle, { borderColor: colors.accent }]}
        >
          <Text style={[styles.buttonText, { color: colors.accent }]}>{t("shuffle", { count: shuffles })}</Text>
        </Pressable>
          ) : null}
        </View>
      ) : null}

      {dragPiece ? (
        <Animated.View pointerEvents="none" style={[styles.preview, previewStyle]}>
          <PieceView piece={dragPiece} cell={cell} gap={GAP} colors={colors} />
        </Animated.View>
      ) : null}

      {tutorial && !state.over && panel === "closed" ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityLiveRegion="polite">
          <Text style={[styles.cardText, { color: colors.ink }]}>
            {t("tutorial", { min: state.config.minWordLength })}
          </Text>
          <Pressable onPress={dismissTutorial} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.ink }]}>
            <Text style={[styles.buttonText, { color: colors.canvas }]}>{t("gotIt")}</Text>
          </Pressable>
        </View>
      ) : null}

      {pendingJoker ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityViewIsModal>
          <Text style={[styles.overTitle, { color: colors.ink }]}>{t("jokerTitle")}</Text>
          <Text style={[styles.cardText, { color: colors.muted }]}>{t("jokerBody")}</Text>
          <View style={styles.jokerGrid}>
            {[...TURKISH_ALPHABET].map((l) => (
              <Pressable
                key={l}
                onPress={() => {
                  const target = pendingJoker;
                  setPendingJoker(null);
                  if (!place(target.slot, target.row, target.col, l)) buzz("fail");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("jokerLetter", { letter: l })}
                style={[styles.jokerKey, { backgroundColor: colors.tile, borderColor: colors.tileEdge }]}
              >
                <Text style={[styles.buttonText, { color: colors.tileInk }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setPendingJoker(null)} accessibilityRole="button" style={[styles.button, styles.outline, { borderColor: colors.ink }]}>
            <Text style={[styles.buttonText, { color: colors.ink }]}>{t("cancel")}</Text>
          </Pressable>
        </View>
      ) : null}

      {panel !== "closed" ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityViewIsModal>
          {panel === "open" ? (
            // Ayarlar uzun: küçük ekranda taşmasın diye kaydırılır.
            <ScrollView style={{ maxHeight: windowHeight * 0.75 }} contentContainerStyle={styles.panelContent}>
              <Text style={[styles.overTitle, { color: colors.ink }]}>{t("settings")}</Text>
              <Pressable
                onPress={() => updateSettings({ haptics: !haptics })}
                accessibilityRole="switch"
                accessibilityState={{ checked: haptics }}
                accessibilityLabel={t("haptics")}
                style={styles.settingRow}
              >
                <Text style={[styles.cardText, { color: colors.ink }]}>{t("haptics")}</Text>
                <Text style={[styles.cardText, { color: colors.accent, fontWeight: "700" }]}>{haptics ? t("on") : t("off")}</Text>
              </Pressable>
              <Pressable
                onPress={() => updateSettings({ locale: nextLocale(settings.locale) })}
                accessibilityRole="button"
                accessibilityLabel={`${t("language")}: ${localeName(settings.locale)}`}
                style={styles.settingRow}
              >
                <Text style={[styles.cardText, { color: colors.ink }]}>{t("language")}</Text>
                <Text style={[styles.cardText, { color: colors.accent, fontWeight: "700" }]}>{localeName(settings.locale)}</Text>
              </Pressable>
              <Text style={[styles.small, { color: colors.muted }]}>
                {t("stats", { best, games: records.games, words: records.words })}
                {records.longestWord > 0 ? t("statsLongest", { length: records.longestWord }) : ""}
              </Text>
              <ProgressSection progress={progress} t={t} colors={colors} onClaim={claim} onTheme={chooseTheme} scheme={scheme} />
              <View style={styles.actions}>
                <Pressable onPress={() => setPanel("confirm-new")} accessibilityRole="button" style={[styles.button, styles.outline, { borderColor: colors.ink }]}>
                  <Text style={[styles.buttonText, { color: colors.ink }]}>{t("newGame")}</Text>
                </Pressable>
                <Pressable onPress={() => setPanel("confirm-erase")} accessibilityRole="button" style={[styles.button, styles.outline, { borderColor: colors.ink }]}>
                  <Text style={[styles.buttonText, { color: colors.ink }]}>{t("eraseData")}</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => setPanel("closed")} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.ink }]}>
                <Text style={[styles.buttonText, { color: colors.canvas }]}>{t("close")}</Text>
              </Pressable>
            </ScrollView>
          ) : (
            <>
              <Text style={[styles.overTitle, { color: colors.ink }]}>{panel === "confirm-new" ? t("confirmNewTitle") : t("confirmEraseTitle")}</Text>
              <Text style={[styles.cardText, { color: colors.muted }]}>
                {panel === "confirm-new"
                  ? t("confirmNewBody", { score: state.score })
                  : t("confirmEraseBody")}
              </Text>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => {
                    if (panel === "confirm-new") restart();
                    else eraseAll();
                    setPanel("closed");
                  }}
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: colors.ink }]}
                >
                  <Text style={[styles.buttonText, { color: colors.canvas }]}>{panel === "confirm-new" ? t("newGame") : t("erase")}</Text>
                </Pressable>
                <Pressable onPress={() => setPanel("open")} accessibilityRole="button" style={[styles.button, styles.outline, { borderColor: colors.ink }]}>
                  <Text style={[styles.buttonText, { color: colors.ink }]}>{t("cancel")}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}

      {state.over && panel === "closed" ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityViewIsModal>
          <Text style={[styles.overTitle, { color: colors.ink }]}>{t("overTitle")}</Text>
          <Text style={[styles.cardText, { color: colors.muted }]}>
            {t("overBody", { score: state.score, words: state.wordCount })}
            {mode === "endless" ? t("overBest", { best }) : ""}
            {mode === "endless" && records.bestAssisted > 0 ? t("overAssisted", { best: records.bestAssisted }) : ""}
          </Text>
          {shuffles > 0 ? <Text style={[styles.cardText, { color: colors.accent }]}>{t("overShuffle")}</Text> : null}
          {mode === "daily" && progress.dailyDone ? <Text style={[styles.cardText, { color: colors.accent }]}>{t("overDailyDone")}</Text> : null}
          <View style={styles.actions}>
            {shuffles > 0 ? (
              <Pressable onPress={() => shuffleTray()} accessibilityRole="button" accessibilityHint={t("shuffleHint")} style={[styles.button, { backgroundColor: colors.accent }]}>
                <Text style={[styles.buttonText, { color: colors.canvas }]}>{t("shuffle", { count: shuffles })}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={restart} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.ink }]}>
              <Text style={[styles.buttonText, { color: colors.canvas }]}>{t("playAgain")}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                Share.share({ message: shareMessage(t, state.score, state.wordCount, meta.longestWord) }).catch(() => undefined);
              }}
              accessibilityRole="button"
              style={[styles.button, styles.outline, { borderColor: colors.ink }]}
            >
              <Text style={[styles.buttonText, { color: colors.ink }]}>{t("share")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

type DragBindings = {
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  dragging: SharedValue<number>;
  boardX: SharedValue<number>;
  boardY: SharedValue<number>;
  lastRow: SharedValue<number>;
  lastCol: SharedValue<number>;
  step: number;
  onDragStart: (slot: number) => void;
  onHover: (slot: number, row: number, col: number) => void;
  onDrop: (slot: number, row: number, col: number) => void;
  finishDrag: () => void;
};

type TraySlotProps = {
  piece: Piece;
  slot: number;
  cell: number;
  slotSize: number;
  trayCell: number;
  trayGap: number;
  colors: Palette;
  t: Translate;
  selected: boolean;
  hidden: boolean;
  ghostSlot: number | null;
  setRef: (view: ViewType | null) => void;
  onSelect: () => void;
  drag: DragBindings;
};

function TraySlot({ piece, slot, cell, slotSize, trayCell, trayGap, colors, t, selected, hidden, setRef, onSelect, drag }: TraySlotProps) {
  const { rows, cols } = pieceSize(piece);
  const width = cols * drag.step - GAP;
  const height = rows * drag.step - GAP;
  // Önizleme parmağın biraz üstünde durur; parmak parçayı kapatmasın.
  const lift = cell * 0.9;
  const { dragX, dragY, dragging, boardX, boardY, lastRow, lastCol, step, onDragStart, onHover, onDrop, finishDrag } = drag;

  const pan = usePanGesture({
    minDistance: 3,
    onActivate: (event) => {
      "worklet";
      dragX.set(event.absoluteX - width / 2);
      dragY.set(event.absoluteY - height - lift);
      dragging.set(1);
      scheduleOnRN(onDragStart, slot);
    },
    onUpdate: (event) => {
      "worklet";
      dragX.set(event.absoluteX - width / 2);
      dragY.set(event.absoluteY - height - lift);
      const col = Math.round((dragX.get() - boardX.get()) / step);
      const row = Math.round((dragY.get() - boardY.get()) / step);
      if (row !== lastRow.get() || col !== lastCol.get()) {
        lastRow.set(row);
        lastCol.set(col);
        scheduleOnRN(onHover, slot, row, col);
      }
    },
    onDeactivate: (event) => {
      "worklet";
      if (event.canceled) scheduleOnRN(finishDrag);
      else scheduleOnRN(onDrop, slot, lastRow.get(), lastCol.get());
    },
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: () => onSelect() });
  const gesture = useCompetingGestures(pan, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={setRef}
        accessible
        accessibilityRole="button"
        accessibilityLabel={describePiece(piece, t, slot)}
        accessibilityHint={t("pieceHint")}
        accessibilityState={{ selected }}
        accessibilityActions={[{ name: "activate" }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "activate") onSelect();
        }}
        style={[
          styles.slot,
          {
            width: slotSize,
            height: Math.min(slotSize, trayCell * 4 + trayGap * 3 + 20),
            borderColor: selected ? colors.accent : "transparent",
            backgroundColor: selected ? colors.accentSoft : "transparent",
            opacity: hidden ? 0.15 : 1,
          },
        ]}
      >
        <PieceView piece={piece} cell={trayCell} gap={trayGap} colors={colors} />
      </View>
    </GestureDetector>
  );
}

const MODES: readonly { id: Mode; label: MessageKey }[] = [
  { id: "endless", label: "modeEndless" },
  { id: "daily", label: "modeDaily" },
  { id: "weekly", label: "modeWeekly" },
];

const MISSION_TEXT: Readonly<Record<Metric, MessageKey>> = {
  moves: "missionMoves",
  words: "missionWords",
  longWords: "missionLongWords",
  score: "missionScore",
  games: "missionGames",
};

/** Seviye, sezon ve görevler (#217). Ödül yalnız XP; satın alma ya da reklam yok. */
const THEME_NAME: Readonly<Record<string, MessageKey>> = { classic: "themeClassic", sea: "themeSea", forest: "themeForest", night: "themeNight" };
const ACH_TEXT: Readonly<Record<Metric, MessageKey>> = {
  moves: "achMoves",
  words: "achWords",
  longWords: "achLongWords",
  score: "achScore",
  games: "achGames",
};

function ProgressSection({
  progress,
  t,
  colors,
  onClaim,
  onTheme,
  scheme,
}: {
  progress: ProgressSummary;
  t: Translate;
  colors: Palette;
  onClaim: (period: Period, id: string) => void;
  onTheme: (id: string) => void;
  scheme: ColorSchemeName | null | undefined;
}) {
  const row = (period: Period, m: MissionStatus) => {
    const label = t(MISSION_TEXT[m.metric], { target: m.target, count: m.target });
    return (
      <View key={m.id} style={styles.settingRow}>
        <Text style={[styles.cardText, styles.missionText, { color: colors.ink }]}>{label}</Text>
        {m.done && !m.claimed ? (
          <Pressable
            onPress={() => onClaim(period, m.id)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${t("claim", { xp: m.xp })}`}
            style={[styles.button, styles.claim, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.buttonText, { color: colors.canvas }]}>{t("claim", { xp: m.xp })}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.small, { color: colors.muted }]}>{m.claimed ? t("claimed") : t("missionValue", { value: m.value, target: m.target })}</Text>
        )}
      </View>
    );
  };
  return (
    <View style={styles.progress} accessibilityLabel={t("progressTitle")}>
      <Text style={[styles.cardText, { color: colors.ink, fontWeight: "700" }]}>{t("progressTitle")}</Text>
      <Text style={[styles.small, { color: colors.muted }]}>{t("progressLevel", { level: progress.level, xp: progress.levelXp, span: progress.levelSpan })}</Text>
      <View style={[styles.bar, { backgroundColor: colors.line }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.barFill, { backgroundColor: colors.accent, width: `${Math.round((progress.levelXp / progress.levelSpan) * 100)}%` }]} />
      </View>
      <Text style={[styles.small, { color: colors.muted }]}>{t("progressSeason", { xp: progress.seasonXp, count: progress.seasonDaysLeft })}</Text>
      <Text style={[styles.small, { color: colors.muted }]}>{t("progressStreak", { count: progress.streak, best: progress.bestStreak })}</Text>
      <Text style={[styles.small, { color: colors.ink, fontWeight: "700" }]}>{t("missionsDaily")}</Text>
      {progress.missions.daily.map((m) => row("daily", m))}
      <Text style={[styles.small, { color: colors.ink, fontWeight: "700" }]}>{t("missionsWeekly")}</Text>
      {progress.missions.weekly.map((m) => row("weekly", m))}

      <Text style={[styles.small, { color: colors.ink, fontWeight: "700" }]}>{t("themesTitle")}</Text>
      <View style={styles.themes}>
        {progress.themes.map((th) => {
          const name = t(THEME_NAME[th.id] ?? "themeClassic");
          return (
            <Pressable
              key={th.id}
              disabled={!th.unlocked}
              onPress={() => onTheme(th.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: th.selected, disabled: !th.unlocked }}
              accessibilityLabel={th.unlocked ? name : t("themeLocked", { name, level: th.level })}
              style={[
                styles.themeChip,
                { borderColor: th.selected ? colors.ink : colors.line, backgroundColor: th.selected ? colors.ink : "transparent", opacity: th.unlocked ? 1 : 0.5 },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: palette(scheme, th.id).accent }]} />
              <Text style={[styles.small, { color: th.selected ? colors.canvas : colors.ink }]}>{th.unlocked ? name : t("themeLevel", { level: th.level })}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.small, { color: colors.ink, fontWeight: "700" }]}>{t("achievementsTitle")}</Text>
      {progress.achievements.map((a) => (
        <View key={a.id} style={styles.achievement}>
          <Text style={[styles.small, styles.missionText, { color: colors.ink }]}>{t(ACH_TEXT[a.metric], { target: a.target.toLocaleString(), count: a.target })}</Text>
          <Text style={[styles.small, { color: a.earned ? colors.accent : colors.muted, fontWeight: a.earned ? "700" : "400" }]}>
            {a.earned ? t("achEarned", { xp: a.xp }) : t("missionValue", { value: a.value, target: a.target })}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 4 },
  panelContent: { gap: 12 },
  themes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  themeChip: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12 },
  swatch: { width: 14, height: 14, borderRadius: 7 },
  achievement: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 28 },
  modes: { width: "100%", maxWidth: 520, flexDirection: "row", gap: 8 },
  modeChip: { flex: 1, minHeight: TOUCH_MIN, borderWidth: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  missionText: { flex: 1, paddingRight: 8 },
  claim: { paddingHorizontal: 12 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  barFill: { height: 6 },
  screen: { flex: 1, alignItems: "center", paddingHorizontal: 16, gap: 10 },
  header: { width: "100%", maxWidth: 520, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 },
  brand: { fontSize: 14, fontWeight: "700", letterSpacing: 2.5 },
  small: { fontSize: 12 },
  scoreBox: { alignItems: "center", minWidth: 90 },
  score: { fontSize: 32, fontWeight: "700", fontVariant: ["tabular-nums"] },
  gain: { fontSize: 13, fontWeight: "700" },
  toggle: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: TOUCH_MIN, justifyContent: "center" },
  words: { minHeight: 20, fontSize: 14, fontWeight: "700", letterSpacing: 1, maxWidth: 520, textAlign: "center" },
  hint: { minHeight: 20, width: "100%", maxWidth: 520, fontSize: 12, lineHeight: 16, textAlign: "center" },
  board: { alignItems: "center" },
  row: { flexDirection: "row" },
  cell: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  cellLetter: { fontWeight: "700" },
  flash: { alignItems: "center", justifyContent: "center" },
  shuffle: { alignSelf: "center" },
  jokerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  jokerKey: { width: TOUCH_MIN, height: TOUCH_MIN, borderWidth: 1, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  goldStar: { position: "absolute", top: 1, right: 3 },
  trayActions: { flexDirection: "row", gap: 10, justifyContent: "center" },
  tray: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: TRAY_GAP, marginTop: 8 },
  slot: { alignItems: "center", justifyContent: "center", borderWidth: 2, borderRadius: 16 },
  preview: { position: "absolute", left: 0, top: 0 },
  card: { position: "absolute", left: 16, right: 16, bottom: 24, maxWidth: 520, alignSelf: "center", borderWidth: 1, borderRadius: 20, padding: 18, gap: 12 },
  cardText: { fontSize: 14, lineHeight: 20 },
  overTitle: { fontSize: 22, fontWeight: "700" },
  button: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 18, minHeight: TOUCH_MIN, justifyContent: "center" },
  buttonText: { fontSize: 15, fontWeight: "700" },
  outline: { borderWidth: 1.5, backgroundColor: "transparent" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  settingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: TOUCH_MIN },
});
