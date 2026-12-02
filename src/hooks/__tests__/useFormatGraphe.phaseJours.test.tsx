import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  formatGrapheQueryKey,
  useAssocierPhaseJour,
  useDissocierPhaseJour,
  useModifierToursPhaseJour,
} from "../useFormatGraphe";
import * as api from "../../api/formatGraphe";

vi.mock("../../api/formatGraphe", () => ({
  associerPhaseJour: vi.fn(),
  dissocierPhaseJour: vi.fn(),
  modifierToursPhaseJour: vi.fn(),
}));

function makeWrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

describe("hooks phase ↔ jour (spec planning-phase-sur-plusieurs-jours)", () => {
  let qc: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it("useModifierToursPhaseJour : appelle l'API puis invalide le graphe", async () => {
    vi.mocked(api.modifierToursPhaseJour).mockResolvedValue(undefined);
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useModifierToursPhaseJour(2, "tok"), {
      wrapper: makeWrapper(qc),
    });

    result.current.mutate({ phaseId: 5, editionJourId: 1, nbTours: 4 });

    await waitFor(() => expect(api.modifierToursPhaseJour).toHaveBeenCalledWith(2, 5, 1, 4, "tok"));
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: formatGrapheQueryKey(2) }),
      ),
    );
  });

  it("useModifierToursPhaseJour : null transmis pour la répartition automatique", async () => {
    vi.mocked(api.modifierToursPhaseJour).mockResolvedValue(undefined);
    const { result } = renderHook(() => useModifierToursPhaseJour(2, "tok"), {
      wrapper: makeWrapper(qc),
    });
    result.current.mutate({ phaseId: 5, editionJourId: 1, nbTours: null });
    await waitFor(() => expect(api.modifierToursPhaseJour).toHaveBeenCalledWith(2, 5, 1, null, "tok"));
  });

  it("useModifierToursPhaseJour : erreur exposée, graphe non invalidé", async () => {
    vi.mocked(api.modifierToursPhaseJour).mockRejectedValue(new Error("409"));
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useModifierToursPhaseJour(2, "tok"), {
      wrapper: makeWrapper(qc),
    });
    result.current.mutate({ phaseId: 5, editionJourId: 1, nbTours: 4 });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("useAssocierPhaseJour : sans nbTours, l'API reçoit undefined ; avec nbTours, la valeur", async () => {
    vi.mocked(api.associerPhaseJour).mockResolvedValue(undefined);
    const { result } = renderHook(() => useAssocierPhaseJour(2, "tok"), {
      wrapper: makeWrapper(qc),
    });
    result.current.mutate({ phaseId: 5, editionJourId: 1 });
    await waitFor(() =>
      expect(api.associerPhaseJour).toHaveBeenCalledWith(2, 5, 1, "tok", undefined),
    );
    result.current.mutate({ phaseId: 5, editionJourId: 2, nbTours: 1 });
    await waitFor(() => expect(api.associerPhaseJour).toHaveBeenCalledWith(2, 5, 2, "tok", 1));
  });

  it("useDissocierPhaseJour : appelle l'API et invalide le graphe", async () => {
    vi.mocked(api.dissocierPhaseJour).mockResolvedValue(undefined);
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useDissocierPhaseJour(2, "tok"), {
      wrapper: makeWrapper(qc),
    });
    result.current.mutate({ phaseId: 5, editionJourId: 2 });
    await waitFor(() => expect(api.dissocierPhaseJour).toHaveBeenCalledWith(2, 5, 2, "tok"));
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: formatGrapheQueryKey(2) }),
      ),
    );
  });
});
