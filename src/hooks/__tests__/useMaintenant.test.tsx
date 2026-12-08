import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMaintenant } from "../useMaintenant";

/** Spec ux-accueil-blocs-selon-formule, Arch D11 : horloge de l'accueil. */
describe("useMaintenant", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renvoie l'heure courante puis la rafraîchit à chaque période", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-05-29T07:10:00Z"));
    const { result } = renderHook(() => useMaintenant(60_000));
    expect(result.current.toISOString()).toBe("2027-05-29T07:10:00.000Z");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.toISOString()).toBe("2027-05-29T07:11:00.000Z");
  });

  it("arrête l'intervalle au démontage", () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(window, "clearInterval");
    const { unmount } = renderHook(() => useMaintenant(1_000));
    unmount();
    expect(clear).toHaveBeenCalled();
  });
});
