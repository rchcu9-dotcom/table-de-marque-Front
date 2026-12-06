import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { CLASSEMENTS_GROUPES_QUERY_KEY, useClassementsGroupes } from "../useClassementsGroupes";
import * as api from "../../api/tournoi";
import type { ClassementGroupe } from "../../api/tournoi";

// Spec tournoi-5v5-selon-formule-sportive (Arch A4, K6) : classements des groupes du graphe.

vi.mock("../../api/tournoi", () => ({
  fetchClassementsGroupes: vi.fn(),
}));

function makeWrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

const CLASSEMENTS: ClassementGroupe[] = [{ groupeId: 11, complet: false, equipes: [] }];

describe("useClassementsGroupes", () => {
  let qc: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('clé sous le préfixe ["classement"] (invalidée par MatchStreamListener sur mise à jour de match)', () => {
    expect(CLASSEMENTS_GROUPES_QUERY_KEY).toEqual(["classement", "groupes"]);
  });

  it("charge les classements de GET /tournoi/classements-groupes", async () => {
    vi.mocked(api.fetchClassementsGroupes).mockResolvedValue(CLASSEMENTS);
    const { result } = renderHook(() => useClassementsGroupes(), { wrapper: makeWrapper(qc) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(CLASSEMENTS);
    expect(api.fetchClassementsGroupes).toHaveBeenCalledTimes(1);
  });

  it("enabled: false → aucune requête (fiche match d'un match non rattaché)", () => {
    renderHook(() => useClassementsGroupes({ enabled: false }), { wrapper: makeWrapper(qc) });
    expect(api.fetchClassementsGroupes).not.toHaveBeenCalled();
  });

  it("invalidation du préfixe [\"classement\"] → nouvelle lecture", async () => {
    vi.mocked(api.fetchClassementsGroupes).mockResolvedValue(CLASSEMENTS);
    const { result } = renderHook(() => useClassementsGroupes(), { wrapper: makeWrapper(qc) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await qc.invalidateQueries({ queryKey: ["classement"] });

    await waitFor(() => expect(api.fetchClassementsGroupes).toHaveBeenCalledTimes(2));
  });
});
