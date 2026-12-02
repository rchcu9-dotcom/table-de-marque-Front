import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  MESSAGE_RIEN_A_ANNULER,
  MESSAGE_SIMULATION_REMPLACEE,
  useAjustementSimulation,
} from "../useAjustementSimulation";
import { planningSimulationQueryKey } from "../usePlanningSimulation";
import * as api from "../../api/planning";
import { ServerError } from "../../api/errors";
import type { SimulationResult, ViolationPlanning } from "../../api/planning";

vi.mock("../../api/planning", () => ({
  ajusterSimulation: vi.fn(),
  ajusterActiviteSimulation: vi.fn(),
  annulerAjustementSimulation: vi.fn(),
}));

/** Spec planning-violations-4 (J11). */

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

const simulation = (id: string, violations: ViolationPlanning[]): SimulationResult => ({
  id,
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

const AVANT = simulation("sim-1", [v("c1", "CHEVAUCHEMENT"), v("c2", "CHEVAUCHEMENT"), v("d1", "DELAI"), v("d2", "DELAI")]);
const APRES = simulation("sim-1", [v("c1", "CHEVAUCHEMENT"), v("c2", "CHEVAUCHEMENT"), v("d2", "DELAI")]);
const REPAS = { kind: "activite" as const, creneauId: 3, equipeRef: "ref:11" };
const MATCH = { kind: "match" as const, numMatch: 14 };

const mock = (f: unknown) => f as ReturnType<typeof vi.fn>;

describe("useAjustementSimulation", () => {
  let qc: QueryClient;
  const rendre = () =>
    renderHook(() => useAjustementSimulation(1, "tok"), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    qc.setQueryData(planningSimulationQueryKey(1), AVANT);
  });

  it("activité : appelle ajusterActiviteSimulation, remplace la simulation, évolution 4 → 3, annulable", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));

    await waitFor(() => expect(result.current.evolution("sim-1")).not.toBeNull());
    expect(api.ajusterActiviteSimulation).toHaveBeenCalledWith(1, "sim-1", 3, "ref:11", { debut: "2026-05-23T08:40:00.000Z" }, "tok");
    expect(api.ajusterSimulation).not.toHaveBeenCalled();
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toEqual(APRES);
    expect(result.current.evolution("sim-1")).toBe("Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1");
    expect(result.current.peutAnnuler("sim-1")).toBe(true);
    expect(result.current.erreur("sim-1")).toBeNull();
  });

  it("match : appelle ajusterSimulation avec { dateHeure }", async () => {
    mock(api.ajusterSimulation).mockResolvedValue(APRES);
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, MATCH, "2026-05-23T09:45:00.000Z"));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));
    expect(api.ajusterSimulation).toHaveBeenCalledWith(1, "sim-1", 14, { dateHeure: "2026-05-23T09:45:00.000Z" }, "tok");
    expect(api.ajusterActiviteSimulation).not.toHaveBeenCalled();
  });

  it("annuler : restaure, message « Ajustement annulé. », bouton masqué", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    mock(api.annulerAjustementSimulation).mockResolvedValue(AVANT);
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));

    act(() => result.current.annuler(APRES));

    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(false));
    expect(api.annulerAjustementSimulation).toHaveBeenCalledWith(1, "sim-1", "tok");
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toEqual(AVANT);
    expect(result.current.evolution("sim-1")).toBe(
      "Ajustement annulé. Violations : 3 → 4 (+1) — Délais insuffisants : 1 → 2",
    );
  });

  it("annuler → 409 : bouton masqué et message « Aucun ajustement à annuler »", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    mock(api.annulerAjustementSimulation).mockRejectedValue(new ServerError(409, "Aucun ajustement à annuler"));
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));

    act(() => result.current.annuler(APRES));

    await waitFor(() => expect(result.current.erreur("sim-1")).toBe(MESSAGE_RIEN_A_ANNULER));
    expect(result.current.peutAnnuler("sim-1")).toBe(false);
  });

  it("ajustement → 404 : invite à relancer la simulation, rien n'est remplacé", async () => {
    mock(api.ajusterActiviteSimulation).mockRejectedValue(new ServerError(404, "Simulation introuvable"));
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));

    await waitFor(() => expect(result.current.erreur("sim-1")).toBe(MESSAGE_SIMULATION_REMPLACEE));
    expect(qc.getQueryData(planningSimulationQueryKey(1))).toEqual(AVANT);
    expect(result.current.peutAnnuler("sim-1")).toBe(false);
    expect(result.current.evolution("sim-1")).toBeNull();
  });

  it("annuler → 404 : bouton masqué, invite à relancer", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    mock(api.annulerAjustementSimulation).mockRejectedValue(new ServerError(404, "introuvable"));
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));

    act(() => result.current.annuler(APRES));

    await waitFor(() => expect(result.current.erreur("sim-1")).toBe(MESSAGE_SIMULATION_REMPLACEE));
    expect(result.current.peutAnnuler("sim-1")).toBe(false);
  });

  it("autre erreur (400 changement de jour) : message du back ; une réussite ultérieure l'efface", async () => {
    mock(api.ajusterActiviteSimulation)
      .mockRejectedValueOnce(new ServerError(400, "Le déplacement d'une activité reste dans sa journée"))
      .mockResolvedValueOnce(APRES);
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-24T08:40:00.000Z"));
    await waitFor(() => expect(result.current.erreur("sim-1")).toBe("Le déplacement d'une activité reste dans sa journée"));

    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.erreur("sim-1")).toBeNull());
  });

  it("erreur non HTTP sans message : message générique", async () => {
    mock(api.ajusterActiviteSimulation).mockRejectedValue("x");
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.erreur("sim-1")).toBe("L'ajustement a échoué."));
  });

  it("états rattachés à l'id : une autre simulation (nouvelle simulation) ne les voit pas", async () => {
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    const { result } = rendre();
    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.peutAnnuler("sim-1")).toBe(true));

    expect(result.current.peutAnnuler("sim-2")).toBe(false);
    expect(result.current.evolution("sim-2")).toBeNull();
    expect(result.current.erreur("sim-2")).toBeNull();
    expect(result.current.peutAnnuler(undefined)).toBe(false);
  });

  it("enCours pendant la requête", async () => {
    let resoudre!: (s: SimulationResult) => void;
    mock(api.ajusterActiviteSimulation).mockReturnValue(new Promise((r) => (resoudre = r)));
    const { result } = rendre();

    act(() => result.current.appliquer(AVANT, REPAS, "2026-05-23T08:40:00.000Z"));
    await waitFor(() => expect(result.current.enCours).toBe(true));

    await act(async () => resoudre(APRES));
    await waitFor(() => expect(result.current.enCours).toBe(false));
  });
});
