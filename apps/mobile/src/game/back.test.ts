import { describe, expect, it } from "vitest";

import { backAction } from "./back";

describe("Android geri tuşu", () => {
  it("açık katman yoksa uygulamadan çıkmaya izin verir", () => {
    expect(backAction("closed", false)).toBe("exit");
  });

  it("ayarları kapatır, onay ekranından ayarlara döner", () => {
    expect(backAction("open", false)).toBe("close-panel");
    expect(backAction("confirm-new", false)).toBe("open-settings");
    expect(backAction("confirm-erase", false)).toBe("open-settings");
  });

  it("joker harf seçiminden vazgeçer; üstte panel varsa önce panel kapanır", () => {
    expect(backAction("closed", true)).toBe("cancel-joker");
    expect(backAction("open", true)).toBe("close-panel");
  });
});
