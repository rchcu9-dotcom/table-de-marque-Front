import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { THEME_OPERATEUR_STORAGE_KEY, useThemeOperateur } from "../useThemeOperateur";

function preferenceSysteme(clair: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: clair && q.includes("light"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("useThemeOperateur", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("par défaut, suit la préférence du système : sombre", () => {
    preferenceSysteme(false);
    expect(renderHook(() => useThemeOperateur()).result.current.theme).toBe("sombre");
  });

  it("par défaut, suit la préférence du système : clair", () => {
    preferenceSysteme(true);
    expect(renderHook(() => useThemeOperateur()).result.current.theme).toBe("clair");
  });

  it("le choix mémorisé prime sur le système", () => {
    preferenceSysteme(true);
    localStorage.setItem(THEME_OPERATEUR_STORAGE_KEY, "sombre");
    expect(renderHook(() => useThemeOperateur()).result.current.theme).toBe("sombre");
  });

  it("une valeur mémorisée invalide est ignorée", () => {
    preferenceSysteme(false);
    localStorage.setItem(THEME_OPERATEUR_STORAGE_KEY, "rose");
    expect(renderHook(() => useThemeOperateur()).result.current.theme).toBe("sombre");
  });

  it("basculer alterne et mémorise le choix", () => {
    preferenceSysteme(false);
    const { result } = renderHook(() => useThemeOperateur());

    act(() => result.current.basculer());
    expect(result.current.theme).toBe("clair");
    expect(localStorage.getItem(THEME_OPERATEUR_STORAGE_KEY)).toBe("clair");

    act(() => result.current.basculer());
    expect(result.current.theme).toBe("sombre");
    expect(localStorage.getItem(THEME_OPERATEUR_STORAGE_KEY)).toBe("sombre");
  });
});
