import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
  fetchReglesMatch: vi.fn(),
  fetchValidation: vi.fn(),
}));
vi.mock("../../api/tableDeMarqueAgenda", () => ({ fetchAgendaGlace: vi.fn() }));

import * as tdm from "../../api/tableDeMarque";
import * as agendaApi from "../../api/tableDeMarqueAgenda";
import { useFeuilleMatchDonnees } from "../useFeuilleMatchDonnees";
import { AGENDA_GLACE_QUERY_KEY } from "../useAgendaGlace";
import { matchLiveQueryKey } from "../useMatchLive";
import { reglesMatchQueryKey } from "../useReglesMatch";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";
import { effectifs30, joueur, live30, REGLES30, validation30 } from "../../utils/__tests__/feuilleMatch.fixture";

// Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap : CA7 (aucun appel hors opérateur),
// CA8 (données relues à l'ouverture malgré le cache persisté).

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function setup(qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda2027());
  mocked(tdm.fetchEffectifsMatch).mockResolvedValue(effectifs30());
  mocked(tdm.fetchMatchLive).mockResolvedValue(live30("PLANIFIE"));
  mocked(tdm.fetchReglesMatch).mockResolvedValue(REGLES30);
  mocked(tdm.fetchValidation).mockResolvedValue(validation30("TERMINE"));
});

function appelsDonnees() {
  return [agendaApi.fetchAgendaGlace, tdm.fetchEffectifsMatch, tdm.fetchMatchLive, tdm.fetchReglesMatch, tdm.fetchValidation].reduce(
    (n, f) => n + mocked(f).mock.calls.length,
    0,
  );
}

describe("useFeuilleMatchDonnees", () => {
  it("CA7 : inactif (non opérateur) → aucune requête", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", false), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(appelsDonnees()).toBe(0);
    expect(result.current.pret).toBe(false);
    expect(result.current.erreur).toBe(false);
  });

  it("numéro invalide → introuvable, aucune requête", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(null, "tok", true), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.introuvable).toBe(true);
    expect(appelsDonnees()).toBe(0);
  });

  it("match PLANIFIE : prêt après relecture, validation non demandée, routes privées avec le token", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(result.current.match?.numMatch).toBe(30);
    expect(result.current.etat).toBe("PLANIFIE");
    expect(result.current.validation).toBeNull();
    expect(tdm.fetchValidation).not.toHaveBeenCalled();
    expect(agendaApi.fetchAgendaGlace).toHaveBeenCalledWith("tok");
    expect(tdm.fetchReglesMatch).toHaveBeenCalledWith(30, "tok");
    expect(tdm.fetchEffectifsMatch).toHaveBeenCalledWith(30);
    expect(result.current.misAJourA).toBeGreaterThan(0);
  });

  it("match TERMINE : la validation est requise et chargée avant d'être prêt", async () => {
    mocked(tdm.fetchMatchLive).mockResolvedValue(live30("TERMINE"));
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(tdm.fetchValidation).toHaveBeenCalledWith(30, "tok");
    expect(result.current.etat).toBe("TERMINE");
    expect(result.current.validation?.etat).toBe("TERMINE");
  });

  it("CA8 : un cache hydraté (ancien) est relu ; pas prêt avant la nouvelle réponse", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10 * 60_000 } } });
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    qc.setQueryData(["effectifs", 30], effectifs30({ joueurs2: [] }));
    qc.setQueryData(matchLiveQueryKey(30), live30("PLANIFIE"));
    qc.setQueryData(reglesMatchQueryKey(30), REGLES30);

    // Effectifs relus : un joueur a été ajouté au dossier entre-temps.
    let repondre!: (v: unknown) => void;
    mocked(tdm.fetchEffectifsMatch).mockReturnValue(new Promise((r) => (repondre = r)));
    const { wrapper } = setup(qc);
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });

    await waitFor(() => expect(tdm.fetchEffectifsMatch).toHaveBeenCalledTimes(1));
    expect(agendaApi.fetchAgendaGlace).toHaveBeenCalledTimes(1);
    expect(tdm.fetchMatchLive).toHaveBeenCalledTimes(1);
    expect(tdm.fetchReglesMatch).toHaveBeenCalledTimes(1);
    expect(result.current.pret).toBe(false);
    expect(result.current.effectifs?.equipe2.joueurs).toEqual([]);

    await act(async () => {
      repondre(effectifs30({ joueurs2: [joueur(302, 99)] }));
    });
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(result.current.effectifs?.equipe2.joueurs.map((j) => j.numero)).toEqual([99]);
  });

  it("match absent de l'agenda ou ligne de surfaçage → introuvable, jamais prêt", async () => {
    const { wrapper } = setup();
    const inconnu = renderHook(() => useFeuilleMatchDonnees(777, "tok", true), { wrapper });
    await waitFor(() => expect(inconnu.result.current.introuvable).toBe(true));
    expect(inconnu.result.current.pret).toBe(false);

    const surfacage = renderHook(() => useFeuilleMatchDonnees(1029, "tok", true), { wrapper });
    await waitFor(() => expect(surfacage.result.current.introuvable).toBe(true));
    expect(surfacage.result.current.match).toBeNull();
  });

  it("introuvable n'est pas conclu sur un agenda en cache non relu", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // Ancien agenda sans le N°30 ; le nouvel agenda (relu) le contient.
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027().filter((i) => !(i.type === "match" && i.numMatch === 30)));
    let repondre!: (v: unknown) => void;
    mocked(agendaApi.fetchAgendaGlace).mockReturnValue(new Promise((r) => (repondre = r)));
    const { wrapper } = setup(qc);
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });
    await waitFor(() => expect(agendaApi.fetchAgendaGlace).toHaveBeenCalled());
    expect(result.current.introuvable).toBe(false);
    await act(async () => repondre(agenda2027()));
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(result.current.introuvable).toBe(false);
  });

  it("erreur sur une source → erreur, pas prêt ; « Réessayer » relance la requête en erreur", async () => {
    mocked(tdm.fetchReglesMatch).mockRejectedValueOnce(new Error("500"));
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });
    await waitFor(() => expect(result.current.erreur).toBe(true));
    expect(result.current.pret).toBe(false);
    const avant = mocked(tdm.fetchEffectifsMatch).mock.calls.length;

    await act(async () => result.current.reessayer());
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(result.current.erreur).toBe(false);
    expect(tdm.fetchReglesMatch).toHaveBeenCalledTimes(2);
    // Seules les requêtes en erreur sont relancées.
    expect(mocked(tdm.fetchEffectifsMatch).mock.calls.length).toBe(avant);
  });

  it("état de référence : agenda pour un résultat hérité (live PLANIFIE), validation non demandée", async () => {
    mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda2027({ 30: { etat: "PLANIFIE", resultatAcquis: true, score1: 3, score2: 1 } }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useFeuilleMatchDonnees(30, "tok", true), { wrapper });
    await waitFor(() => expect(result.current.pret).toBe(true));
    expect(result.current.match?.resultatAcquis).toBe(true);
    expect(result.current.etat).toBe("PLANIFIE");
    expect(tdm.fetchValidation).not.toHaveBeenCalled();
  });
});
