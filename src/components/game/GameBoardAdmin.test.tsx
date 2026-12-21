// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { standardPuzzle } from "@/features/game/fixtures";

let resolveAdmin: (value: boolean) => void = () => {};
vi.mock("@/lib/auth/admin", () => ({
  currentUserIsAdmin: vi.fn(() => new Promise<boolean>((resolve) => { resolveAdmin = resolve; })),
}));
vi.mock("@/lib/auth/client", async (original) => ({
  ...(await original<typeof import("@/lib/auth/client")>()),
  readStoredSession: () => ({ accessToken: "t", refreshToken: "r", expiresAt: Date.now() + 3_600_000, user: { id: "u" } }),
}));

import { GameBoard } from "./GameBoard";

const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe("GameBoard admin modu", () => {
  it("admin yetkisi açılış sırasında gelince açılış katmanı kalkar ve kartlar seçilir", async () => {
    render(<GameBoard puzzle={standardPuzzle} />);
    await wait(300);
    await act(async () => { resolveAdmin(true); });
    await screen.findAllByText(/Admin modu ·/);
    const shuffle = screen.getByRole("button", { name: "Karıştır" });
    for (let i = 0; i < 120 && shuffle.hasAttribute("disabled"); i++) await wait(100);
    expect(shuffle.hasAttribute("disabled")).toBe(false);
    expect([...document.querySelectorAll("section[aria-label]")].map((el) => el.getAttribute("aria-label"))).not.toContain("Oyun açılışı");
    const word = standardPuzzle.groups[0].words[0].text;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${word}`) }));
    expect(screen.getByText("1/4 seçili")).toBeTruthy();
  }, 30_000);
});
