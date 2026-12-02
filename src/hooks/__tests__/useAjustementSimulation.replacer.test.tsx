import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { MESSAGE_SIMULATION_REMPLACEE, useAjustementSimulation } from "../useAjustementSimulation";
import { planningSimulationQueryKey } from "../usePlanningSimulation";
import { suggestionsQueryKey } from "../useSuggestionsCorrection";
import * as api from "../../api/planning";
import { ServerError } from "../../api/errors";
import type { SimulationResult, ViolationPlanning } from "../../api/planning";

vi.mock("../../api/planning", () => ({
  ajusterSimulation: vi.fn(),
  ajusterActiviteSimulation: vi.fn(),
  annulerAjustementSimulation: vi.fn(),
  replacerActivitesEquipe: vi.fn(),
}));

/** Spec planning-violations-5 (K11) : replacement et invalidation des suggestions. */

const v = (id: string, type: ViolationPlanning["type"]): ViolationPlanning => ({
  id,
  type,
  gravite: type === "DELAI" ? "avertissement" : "bloquante",
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  message: id,
});

const simulation = (violations: ViolationPlanning[]): SimulationResult => ({
  id: "sim-1",
  editionId: 1,
  generatedAt: "2026-05-23T08:00:00.000Z",
  score: { penalty: 0, slack: 0 },
  violations: violations.map((x) => x.message),
  violationsDetail: violations,
  equipes: [],
  matches: [],
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
});

const AVANT = simulation([v("c1", "CHEVAUCHEMENT"), v("c2", "CHEVAUCHEMENT"), v("d1", "DELAI"), v("d2", "DELAI")]);
const APRES = simulation([v("c1", "CHEVAUCHEMENT"), v("c2", "CHEVAUCHEMENT"), v("d2", "DELAI")]);
const MESSAGE = "Activités de Lyon replacées (J1) : Repas 11:15 → 10:00";
const INCHANGEE = "Aucune place n'améliore la situation de Lyon le J1 : simulation inchangée.";
const CLE_SUGGESTIONS = suggestionsQueryKey(1, "sim-1", "d1");

const mock = (f: unknown) => f as ReturnType<typeof vi.fn>;

describe("useAjustementSimulation — replacer (feature 5)", () => {
  let qc: QueryClient;
  const rendre = () =>
    renderHook(() => useAjustementSimulation(1, "tok"), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    qc.setQueryData(planningSimulationQueryKey(1), AVANT);
    qc.setQueryData(CLE_SUGGESTIONS, [{ id: "s" }]);
  });

  it("appliqué : simulation remplacée, annulable, message du back puis évolution", async () => {
    mock(api.replacerActivitesEquipe).mockResolvedValue({ applique: true, message: MESSAGE, simulation: APRES });
    const { result } = rendre();

    act(() => result.current.replacer(AVANT, "ref:11", 1));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));
    expect(api.replacerActivitesEquipe).toHaveBeenCalledWith(1, "sim-1", "ref:11", 1, "tok");
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toEqual(APRES);
    expect(result.current.evolution("sim-1")).toBe(
      `${MESSAGE}. Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1`,
    );
    expect(result.current.erreur("sim-1")).toBeNull();
  });

  it("appliqué : les suggestions en cache sont retirées", async () => {
    mock(api.replacerActivitesEquipe).mockResolvedValue({ applique: true, message: MESSAGE, simulation: APRES });
    const { result } = rendre();

    act(() => result.current.replacer(AVANT, "ref:11", 1));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));
    expect(qc.getQueryData(CLE_SUGGESTIONS)).toBeUndefined();
  });

  it("non appliqué : message seul, simulation et suggestions inchangées, rien à annuler", async () => {
    mock(api.replacerActivitesEquipe).mockResolvedValue({ applique: false, message: INCHANGEE, simulation: AVANT });
    const { result } = rendre();

    act(() => result.current.replacer(AVANT, "ref:11", 1));

    await waitFor(() => expect(result.current.evolution("sim-1")).toBe(INCHANGEE));
    expect(result.current.peutAnnuler("sim-1")).toBe(false);
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toBe(AVANT);
    expect(qc.getQueryData(CLE_SUGGESTIONS)).toEqual([{ id: "s" }]);
  });

  it("critère 5 : un replacement appliqué s'annule", async () => {
    mock(api.replacerActivitesEquipe).mockResolvedValue({ applique: true, message: MESSAGE, simulation: APRES });
    mock(api.annulerAjustementSimulation).mockResolvedValue(AVANT);
    const { result } = rendre();
    act(() => result.current.replacer(AVANT, "ref:11", 1));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));

    act(() => result.current.annuler(APRES));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(false));
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toEqual(AVANT);
  });

  it("erreur 404 : message « relancez la simulation »", async () => {
    mock(api.replacerActivitesEquipe).mockRejectedValue(new ServerError(404, "introuvable"));
    const { result } = rendre();

    act(() => result.current.replacer(AVANT, "ref:11", 1));

    await waitFor(() => expect(result.current.erreur("sim-1")).toBe(MESSAGE_SIMULATION_REMPLACEE));
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toBe(AVANT);
  });

  it("enCours pendant le replacement", async () => {
    let resoudre!: (r: unknown) => void;
    mock(api.replacerActivitesEquipe).mockReturnValue(new Promise((r) => (resoudre = r)));
    const { result } = rendre();

    act(() => result.current.replacer(AVANT, "ref:11", 1));
    await waitFor(() => expect(result.current.enCours).toBe(true));

    await act(async () => resoudre({ applique: false, message: INCHANGEE, simulation: AVANT }));
    await waitFor(() => expect(result.current.enCours).toBe(false));
  });

  it("un ajustement réussi retire aussi les suggestions", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, { kind: "activite", creneauId: 3, equipeRef: "ref:11" }, "2026-05-23T08:40:00.000Z"));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));
    expect(qc.getQueryData(CLE_SUGGESTIONS)).toBeUndefined();
  });

  it("l'annulation retire aussi les suggestions", async () => {
    mock(api.ajusterSimulation).mockResolvedValue(APRES);
    mock(api.annulerAjustementSimulation).mockResolvedValue(AVANT);
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, { kind: "match", numMatch: 14 }, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));
    qc.setQueryData(CLE_SUGGESTIONS, [{ id: "s2" }]);

    act(() => result.current.annuler(APRES));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(false));
    expect(qc.getQueryData(CLE_SUGGESTIONS)).toBeUndefined();
  });
});
