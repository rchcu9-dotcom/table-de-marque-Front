import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("../../api/tableDeMarque", () => ({
  fetchValidation: vi.fn(),
  validerResultat: vi.fn(),
  rouvrirResultat: vi.fn(),
}));

import * as api from "../../api/tableDeMarque";
import { ServerError } from "../../api/errors";
import { useRouvrirResultat, useValidation, useValiderResultat, validationQueryKey } from "../useValidation";
import { matchLiveQueryKey } from "../useMatchLive";
import { AGENDA_GLACE_QUERY_KEY } from "../useAgendaGlace";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";
import type { AgendaGlaceItem, AgendaMatch } from "../../api/tableDeMarqueAgenda";

// Spec tdm-validation-resultat-et-impact, track A6 (API et hooks).

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}

const item = (qc: QueryClient, n: number) =>
  qc.getQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY)!.find((i): i is AgendaMatch => i.type === "match" && i.numMatch === n)!;

describe("useValidation", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["TERMINE", "tok", true],
    ["VALIDE", "tok", true],
    ["EN_PAUSE", "tok", false],
    ["TERMINE", null, false],
  ])("état %s, token %p : requête active = %p", async (etat, token, actif) => {
    mocked(api.fetchValidation).mockResolvedValue({ numMatch: 29 });
    const { wrapper } = setup();
    renderHook(() => useValidation(29, token, etat), { wrapper });

    if (actif) await waitFor(() => expect(api.fetchValidation).toHaveBeenCalledWith(29, "tok"));
    else {
      await new Promise((r) => setTimeout(r, 20));
      expect(api.fetchValidation).not.toHaveBeenCalled();
    }
  });

  it("valider : état live et agenda écrits tout de suite (acquis), puis caches invalidés", async () => {
    mocked(api.validerResultat).mockResolvedValue({
      matchLive: { etat: "VALIDE", score1Cache: 4, score2Cache: 2 },
      impact: {},
    });
    const { qc, wrapper } = setup();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027({ 29: { etat: "TERMINE" } }));
    qc.setQueryData(matchLiveQueryKey(29), { matchLive: { numMatch: 29, etat: "TERMINE", score1Cache: 4, score2Cache: 2 }, buts: [], penalites: [] });
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useValiderResultat(29), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ payload: { initiales: "JD" }, token: "tok" });
    });

    expect(api.validerResultat).toHaveBeenCalledWith(29, { initiales: "JD" }, "tok");
    expect(item(qc, 29)).toMatchObject({ etat: "VALIDE", resultatAcquis: true, score1: 4, score2: 2 });
    expect(qc.getQueryData<{ matchLive: { etat: string } }>(matchLiveQueryKey(29))!.matchLive.etat).toBe("VALIDE");
    const cles = spy.mock.calls.map((c) => JSON.stringify(c[0]!.queryKey));
    expect(cles).toEqual(
      expect.arrayContaining([JSON.stringify(validationQueryKey(29)), '["tdm-agenda"]', '["classement"]', '["matches"]']),
    );
  });

  it("valider refusé : état de validation et état live relus", async () => {
    mocked(api.validerResultat).mockRejectedValue(new ServerError(422, "Validation impossible"));
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useValiderResultat(29), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ payload: { initiales: "JD" }, token: "tok" }).catch(() => {});
    });

    const cles = spy.mock.calls.map((c) => JSON.stringify(c[0]!.queryKey));
    expect(cles).toEqual([JSON.stringify(validationQueryKey(29)), JSON.stringify(matchLiveQueryKey(29))]);
  });

  it("rouvrir : l'agenda repasse non acquis (TERMINE)", async () => {
    mocked(api.rouvrirResultat).mockResolvedValue({
      matchLive: { etat: "TERMINE", score1Cache: 3, score2Cache: 1 },
      placesRetirees: [],
      placesConservees: [],
    });
    const { qc, wrapper } = setup();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    const { result } = renderHook(() => useRouvrirResultat(28), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ motif: "Erreur de buteur", token: "tok" });
    });

    expect(api.rouvrirResultat).toHaveBeenCalledWith(28, "Erreur de buteur", "tok");
    expect(item(qc, 28)).toMatchObject({ etat: "TERMINE", resultatAcquis: false });
  });
});
