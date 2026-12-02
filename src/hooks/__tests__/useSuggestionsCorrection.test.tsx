import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { suggestionsQueryKey, useSuggestionsCorrection } from "../useSuggestionsCorrection";
import * as api from "../../api/planning";
import type { ViolationPlanning } from "../../api/planning";

vi.mock("../../api/planning", () => ({
  fetchSuggestionsCorrection: vi.fn(),
}));

/** Spec planning-violations-5 (K11). */

const mock = (f: unknown) => f as ReturnType<typeof vi.fn>;

const v = (type: ViolationPlanning["type"], id = `${type}:x`): ViolationPlanning => ({
  id,
  type,
  gravite: "avertissement",
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  message: id,
});

const SUGGESTIONS = [
  {
    id: "a:3:ref:11:-35",
    libelle: "Avancer le Repas de Lyon de 35 min (11:15 → 10:40)",
    cible: { kind: "activite" as const, creneauId: 3, equipeRef: "ref:11" },
    nouvelleHeure: "2026-05-23T08:40:00.000Z",
    decalageMin: -35,
    delta: { avant: 4, apres: 3, bloquantesAvant: 2, bloquantesApres: 2 },
  },
];

describe("suggestionsQueryKey", () => {
  it("préfixe par édition (pour tout retirer), clé complète par simulation et violation", () => {
    expect(suggestionsQueryKey(1)).toEqual(["planning-suggestions", 1]);
    expect(suggestionsQueryKey(1, "sim-1", "DELAI:x")).toEqual(["planning-suggestions", 1, "sim-1", "DELAI:x"]);
  });
});

describe("useSuggestionsCorrection", () => {
  let qc: QueryClient;
  const rendre = (violation: ViolationPlanning | null) =>
    renderHook(() => useSuggestionsCorrection(1, "sim-1", violation, "tok"), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it.each(["DELAI", "CHEVAUCHEMENT"] as const)("%s : charge les suggestions de la violation", async (type) => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue(SUGGESTIONS);
    const violation = v(type);

    const { result } = rendre(violation);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(SUGGESTIONS);
    expect(api.fetchSuggestionsCorrection).toHaveBeenCalledWith(1, "sim-1", violation.id, "tok");
    expect(qc.getQueryData(suggestionsQueryKey(1, "sim-1", violation.id))).toEqual(SUGGESTIONS);
  });

  it.each(["HORS_HORAIRES", "PATINOIRE", "DEPENDANCE", "EQUIPES_FICTIVES"] as const)(
    "%s : aucune requête",
    async (type) => {
      const { result } = rendre(v(type));

      await new Promise((r) => setTimeout(r, 20));
      expect(api.fetchSuggestionsCorrection).not.toHaveBeenCalled();
      expect(result.current.fetchStatus).toBe("idle");
    },
  );

  it("sans violation : aucune requête", async () => {
    rendre(null);
    await new Promise((r) => setTimeout(r, 20));
    expect(api.fetchSuggestionsCorrection).not.toHaveBeenCalled();
  });

  it("staleTime 0 : un nouveau montage recharge", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue(SUGGESTIONS);
    const violation = v("DELAI");
    const premier = rendre(violation);
    await waitFor(() => expect(premier.result.current.isSuccess).toBe(true));
    premier.unmount();

    const second = rendre(violation);

    await waitFor(() => expect(api.fetchSuggestionsCorrection).toHaveBeenCalledTimes(2));
    expect(second.result.current.data).toEqual(SUGGESTIONS);
  });

  it("erreur : exposée, sans rejeu par le hook", async () => {
    mock(api.fetchSuggestionsCorrection).mockRejectedValue(new Error("boom"));

    const { result } = rendre(v("DELAI"));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(api.fetchSuggestionsCorrection).toHaveBeenCalledTimes(1);
  });
});
