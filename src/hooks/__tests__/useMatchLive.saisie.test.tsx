import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  modifierBut: vi.fn(),
  modifierPenalite: vi.fn(),
}));
import * as api from "../../api/tableDeMarque";
import { matchLiveQueryKey, useModifierBut, useModifierPenalite } from "../useMatchLive";

// Correction d'un événement (spec §2.4) : même invalidation que l'ajout et la suppression.

const wrapper = (qc: QueryClient) =>
  function W({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };

describe("useModifierBut / useModifierPenalite", () => {
  let qc: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient();
  });

  it("useModifierBut appelle modifierBut(n, id, payload, token) puis invalide ['match-live', n]", async () => {
    (api.modifierBut as ReturnType<typeof vi.fn>).mockResolvedValue({});
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useModifierBut(29), { wrapper: wrapper(qc) });
    const payload = { equipeId: 10, buteurId: 112, tempsJeuSecondes: 60 };

    act(() => result.current.mutate({ id: 5, payload, token: "tok" }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.modifierBut).toHaveBeenCalledWith(29, 5, payload, "tok");
    expect(spy).toHaveBeenCalledWith({ queryKey: matchLiveQueryKey(29) });
  });

  it("useModifierPenalite appelle modifierPenalite(n, id, payload, token) puis invalide", async () => {
    (api.modifierPenalite as ReturnType<typeof vi.fn>).mockResolvedValue({});
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useModifierPenalite(29), { wrapper: wrapper(qc) });
    const payload = { equipeId: 10, joueurId: 109, typePenaliteCode: "mineure", dureeSecondes: 90, tempsJeuDebut: 1 };

    act(() => result.current.mutate({ id: 8, payload, token: "tok" }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.modifierPenalite).toHaveBeenCalledWith(29, 8, payload, "tok");
    expect(spy).toHaveBeenCalledWith({ queryKey: matchLiveQueryKey(29) });
  });

  it("échec : pas d'invalidation, erreur exposée", async () => {
    (api.modifierBut as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("422"));
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useModifierBut(29), { wrapper: wrapper(qc) });

    act(() => result.current.mutate({ id: 5, payload: { equipeId: 10, buteurId: 1, tempsJeuSecondes: 0 }, token: "t" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(spy).not.toHaveBeenCalled();
  });
});
