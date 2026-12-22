export type Panel = "closed" | "open" | "confirm-new" | "confirm-erase";

export type BackAction = "cancel-joker" | "open-settings" | "close-panel" | "exit";

/** Android geri tuşu: önce en üstteki katman kapanır, açık katman yoksa sistem uygulamadan çıkar. */
export function backAction(panel: Panel, jokerOpen: boolean): BackAction {
  if (panel === "confirm-new" || panel === "confirm-erase") return "open-settings";
  if (panel === "open") return "close-panel";
  return jokerOpen ? "cancel-joker" : "exit";
}
