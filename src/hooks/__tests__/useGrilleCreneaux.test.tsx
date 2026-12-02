import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { useApercuGrille, useGenererGrille } from "../useGrilleCreneaux";
import { creneauxActiviteQueryKey } from "../useCreneauxActivite";
import * as api from "../../api/parametresSportifs";

/** Hooks de la grille de créneaux (spec planning-generation-grille-creneaux-activite, G2 et §4 Front). */
vi.mock("../../api/parametresSportifs", () => ({
  apercuGrilleCreneaux: vi.fn(),
  genererGrilleCreneaux: vi.fn(),
}));

const PAYLOAD = { activiteId: 1, jourId: 1, heureDebut: "2027-05-29T09:20:00.000Z", decalageMin: 5 };

function wrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

describe("useGrilleCreneaux", () => {
  let qc: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  });

  it("useApercuGrille : appelle l'aperçu avec l'édition, le corps et le token, sans invalider les créneaux", async () => {
    vi.mocked(api.apercuGrilleCreneaux).mockResolvedValue({ creneaux: [] } as never);
    const invalidate = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useApercuGrille(2, "tok"), { wrapper: wrapper(qc) });

    result.current.mutate(PAYLOAD);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.apercuGrilleCreneaux).toHaveBeenCalledWith(2, PAYLOAD, "tok");
    expect(result.current.data).toEqual({ creneaux: [] });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("useGenererGrille : appelle la génération puis relit les créneaux de l'édition", async () => {
    vi.mocked(api.genererGrilleCreneaux).mockResolvedValue({ crees: [], supprimes: 0 } as never);
    const invalidate = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useGenererGrille(2, "tok"), { wrapper: wrapper(qc) });

    result.current.mutate({ ...PAYLOAD, remplacerLibres: true });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.genererGrilleCreneaux).toHaveBeenCalledWith(2, { ...PAYLOAD, remplacerLibres: true }, "tok");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: creneauxActiviteQueryKey(2) });
  });

  it("useGenererGrille : en cas d'erreur (409), l'erreur est exposée et les créneaux ne sont pas relus", async () => {
    vi.mocked(api.genererGrilleCreneaux).mockRejectedValue(new Error("409"));
    const invalidate = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();
    const { result } = renderHook(() => useGenererGrille(2, "tok"), { wrapper: wrapper(qc) });

    result.current.mutate(PAYLOAD);

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(new Error("409"));
    expect(invalidate).not.toHaveBeenCalled();
    expect(api.genererGrilleCreneaux).toHaveBeenCalledTimes(1);
  });
});
