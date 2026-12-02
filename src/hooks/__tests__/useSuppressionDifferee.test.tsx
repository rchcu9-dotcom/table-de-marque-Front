import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { DELAI_ANNULATION_MS, useSuppressionDifferee } from "../useSuppressionDifferee";
import { useTempsDeJeu } from "../useTempsDeJeu";
import { reglesMatchQueryKey, useReglesMatch } from "../useReglesMatch";

vi.mock("../../api/tableDeMarque", () => ({ fetchReglesMatch: vi.fn() }));
import * as api from "../../api/tableDeMarque";
import { REGLES } from "../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.4 : suppression annulable pendant 8 s.

describe("useSuppressionDifferee", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const suppression = (cle: string, executer = vi.fn()) => ({ cle, libelle: `${cle} supprimé`, executer });

  it("délai par défaut : 8 s", () => {
    expect(DELAI_ANNULATION_MS).toBe(8000);
  });

  it("le DELETE part à l'échéance de 8 s, pas avant", () => {
    const { result } = renderHook(() => useSuppressionDifferee());
    const s = suppression("but-1");
    act(() => result.current.programmer(s));
    expect(result.current.enAttente.map((x) => x.cle)).toEqual(["but-1"]);
    expect(result.current.estEnAttente("but-1")).toBe(true);

    act(() => vi.advanceTimersByTime(7999));
    expect(s.executer).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(s.executer).toHaveBeenCalledTimes(1);
    expect(result.current.enAttente).toEqual([]);
    expect(result.current.estEnAttente("but-1")).toBe(false);
  });

  it("annuler : aucun DELETE, même après le délai", () => {
    const { result } = renderHook(() => useSuppressionDifferee());
    const s = suppression("but-1");
    act(() => result.current.programmer(s));
    act(() => vi.advanceTimersByTime(5000));
    act(() => result.current.annuler("but-1"));
    expect(result.current.enAttente).toEqual([]);
    act(() => vi.advanceTimersByTime(60_000));
    expect(s.executer).not.toHaveBeenCalled();
  });

  it("annuler une clé inconnue : sans effet", () => {
    const { result } = renderHook(() => useSuppressionDifferee());
    const s = suppression("but-1");
    act(() => result.current.programmer(s));
    act(() => result.current.annuler("penalite-9"));
    expect(result.current.enAttente).toHaveLength(1);
  });

  it("programmer deux fois la même clé : un seul minuteur, un seul DELETE", () => {
    const { result } = renderHook(() => useSuppressionDifferee());
    const s = suppression("but-1");
    act(() => result.current.programmer(s));
    act(() => vi.advanceTimersByTime(4000));
    act(() => result.current.programmer(s));
    expect(result.current.enAttente).toHaveLength(1);
    act(() => vi.advanceTimersByTime(4000));
    expect(s.executer).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(8000));
    expect(s.executer).toHaveBeenCalledTimes(1);
  });

  it("plusieurs suppressions : un minuteur chacune, annulation indépendante", () => {
    const { result } = renderHook(() => useSuppressionDifferee());
    const a = suppression("but-1");
    const b = suppression("penalite-2");
    act(() => result.current.programmer(a));
    act(() => vi.advanceTimersByTime(3000));
    act(() => result.current.programmer(b));
    act(() => result.current.annuler("but-1"));
    act(() => vi.advanceTimersByTime(8000));
    expect(a.executer).not.toHaveBeenCalled();
    expect(b.executer).toHaveBeenCalledTimes(1);
  });

  it("démontage (changement de match) : les suppressions en attente sont exécutées immédiatement", () => {
    const { result, unmount } = renderHook(() => useSuppressionDifferee());
    const a = suppression("but-1");
    const b = suppression("penalite-2");
    const annulee = suppression("but-3");
    act(() => {
      result.current.programmer(a);
      result.current.programmer(b);
      result.current.programmer(annulee);
    });
    act(() => result.current.annuler("but-3"));
    unmount();
    expect(a.executer).toHaveBeenCalledTimes(1);
    expect(b.executer).toHaveBeenCalledTimes(1);
    expect(annulee.executer).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(a.executer).toHaveBeenCalledTimes(1);
  });

  it("délai paramétrable", () => {
    const { result } = renderHook(() => useSuppressionDifferee(1000));
    const s = suppression("but-1");
    act(() => result.current.programmer(s));
    act(() => vi.advanceTimersByTime(1000));
    expect(s.executer).toHaveBeenCalled();
  });
});

describe("useTempsDeJeu", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("chrono arrêté : temps écoulé, sans minuteur", () => {
    const { result } = renderHook(() =>
      useTempsDeJeu({ tempsEcouleSecondes: 125, chronoEnCours: false, chronoDerniereMajAt: null } as never),
    );
    expect(result.current).toBe(125);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("chrono en marche : rafraîchi chaque seconde", () => {
    vi.setSystemTime(new Date("2027-05-22T10:00:00.000Z"));
    const { result } = renderHook(() =>
      useTempsDeJeu({ tempsEcouleSecondes: 100, chronoEnCours: true, chronoDerniereMajAt: "2027-05-22T10:00:00.000Z" } as never),
    );
    expect(result.current).toBe(100);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe(103);
  });

  it("sans état : 0", () => {
    expect(renderHook(() => useTempsDeJeu(undefined)).result.current).toBe(0);
  });
});

describe("useReglesMatch", () => {
  const wrapper = (qc: QueryClient) =>
    function W({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    };

  beforeEach(() => vi.clearAllMocks());

  it("clé ['tdm-regles', n]", () => {
    expect(reglesMatchQueryKey(29)).toEqual(["tdm-regles", 29]);
  });

  it("charge les règles avec le token", async () => {
    (api.fetchReglesMatch as ReturnType<typeof vi.fn>).mockResolvedValue(REGLES);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useReglesMatch(29, "tok"), { wrapper: wrapper(qc) });
    await waitFor(() => expect(result.current.data).toEqual(REGLES));
    expect(api.fetchReglesMatch).toHaveBeenCalledWith(29, "tok");
  });

  it("sans token ou sans match : aucune requête", () => {
    const qc = new QueryClient();
    renderHook(() => useReglesMatch(29, null), { wrapper: wrapper(qc) });
    renderHook(() => useReglesMatch(undefined, "tok"), { wrapper: wrapper(qc) });
    expect(api.fetchReglesMatch).not.toHaveBeenCalled();
  });
});
