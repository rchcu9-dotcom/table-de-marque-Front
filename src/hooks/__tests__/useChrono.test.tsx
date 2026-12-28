import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useChrono } from "../useChrono";
import { _reinitialiserStore } from "../../utils/chrono/chronoStore";

describe("useChrono", () => {
  beforeEach(() => {
    sessionStorage.clear();
    _reinitialiserStore();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  });
  afterEach(() => vi.useRealTimers());

  it("le temps écoulé se met à jour pendant la course, puis se fige", () => {
    const { result } = renderHook(() => useChrono("k"));
    expect(result.current.etat).toBe("pret");
    act(() => result.current.demarrer());
    act(() => {
      vi.advanceTimersByTime(1_500);
    });
    expect(result.current.etat).toBe("en_cours");
    expect(result.current.ecouleMs).toBeGreaterThanOrEqual(1_450);
    act(() => result.current.arreter());
    const fige = result.current.ecouleMs;
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.ecouleMs).toBe(fige);
    act(() => result.current.reinitialiser());
    expect(result.current).toMatchObject({ etat: "pret", ecouleMs: 0 });
  });

  it("deux composants sur la même clé partagent le même chrono", () => {
    const a = renderHook(() => useChrono("k"));
    const b = renderHook(() => useChrono("k"));
    act(() => a.result.current.demarrer());
    expect(b.result.current.etat).toBe("en_cours");
  });

  it("des clés différentes sont indépendantes", () => {
    const a = renderHook(() => useChrono("a"));
    const b = renderHook(() => useChrono("b"));
    act(() => a.result.current.demarrer());
    expect(b.result.current.etat).toBe("pret");
  });
});
