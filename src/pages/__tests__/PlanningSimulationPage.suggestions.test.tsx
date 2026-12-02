import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import PlanningSimulationPage from "../PlanningSimulationPage";
import type { SimulationResult, SuggestionCorrection } from "../../api/planning";

vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    role: "ORGANISATEUR",
    token: "test-token",
    edition: { id: 1 },
    isLoading: false,
  }),
}));

vi.mock("../../api/planning", () => ({
  simulerPlanning: vi.fn(),
  confirmerPlanning: vi.fn(),
  ajusterSimulation: vi.fn(),
  ajusterActiviteSimulation: vi.fn(),
  annulerAjustementSimulation: vi.fn(),
  exporterSimulation: vi.fn(),
  fetchSuggestionsCorrection: vi.fn(),
  replacerActivitesEquipe: vi.fn(),
}));

import * as api from "../../api/planning";

/** Spec planning-violations-5 (K13) : suggestions et replacement depuis la page. */

const mock = (f: unknown) => f as ReturnType<typeof vi.fn>;
// Heures construites en local : le panneau raisonne dans le fuseau du navigateur.
const local = (h: number, m: number) => new Date(2026, 4, 23, h, m).toISOString();

const MSG_DELAI =
  "Les Aigles — J1 : Repas (11:15–11:47) puis match n°1 contre Les Loups (12:00) : 13 min d'écart, 45 min exigées (il manque 32 min)";
const MSG_HORS = "Match n°1 (jour 1) hors horaires : fin 12:27 après la fin de la journée";
const REPAS = {
  creneauId: 3,
  activiteId: 10,
  activiteLabel: "Repas",
  equipeRef: "real:1",
  equipeNom: "Les Aigles",
  debut: local(11, 15),
  fin: local(11, 47),
};
const violationDelai = {
  id: "DELAI:real:1:a:3:real:1+m:1",
  type: "DELAI" as const,
  gravite: "avertissement" as const,
  jour: 1,
  equipe: { ref: "real:1", nom: "Les Aigles" },
  elements: [
    { kind: "activite" as const, activiteId: 10, label: "Repas", creneauId: 3, equipeRef: "real:1", debut: local(11, 15), fin: local(11, 47) },
    { kind: "match" as const, numMatch: 1, debut: local(12, 0), fin: local(12, 27), patinoire: null },
  ],
  exigeMin: 45,
  constateMin: 13,
  manqueMin: 32,
  message: MSG_DELAI,
};
const violationHors = {
  ...violationDelai,
  id: "HORS_HORAIRES:-:m:1:fin",
  type: "HORS_HORAIRES" as const,
  equipe: null,
  elements: [violationDelai.elements[1]],
  exigeMin: null,
  constateMin: null,
  manqueMin: 27,
  message: MSG_HORS,
};
const AVANT: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: "2026-09-05T10:00:00.000Z",
  score: { penalty: 0, slack: 10 },
  equipes: [
    { ref: "real:1", nom: "Les Aigles", fictive: false, equipeId: 1 },
    { ref: "real:2", nom: "Les Loups", fictive: false, equipeId: 2 },
  ],
  matches: [
    {
      numMatch: 1,
      jour: 1,
      matchCase: 1,
      equipe1Ref: "real:1",
      equipe1Nom: "Les Aigles",
      equipe2Ref: "real:2",
      equipe2Nom: "Les Loups",
      dateHeure: local(12, 0),
      dureeMin: 27,
      is3v3: false,
      poule: "A",
      phase: "BRASSAGE",
    },
  ],
  activites: [REPAS],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
  violations: [MSG_DELAI, MSG_HORS],
  violationsDetail: [violationDelai, violationHors],
};
const APRES: SimulationResult = {
  ...AVANT,
  activites: [{ ...REPAS, debut: local(10, 40), fin: local(11, 12) }],
  violations: [MSG_HORS],
  violationsDetail: [violationHors],
};

const LIBELLE = "Avancer le Repas de Les Aigles de 35 min (11:15 → 10:40)";
const SUGGESTION: SuggestionCorrection = {
  id: "a:3:real:1:-35",
  libelle: LIBELLE,
  cible: { kind: "activite", creneauId: 3, equipeRef: "real:1" },
  nouvelleHeure: local(10, 40),
  decalageMin: -35,
  delta: { avant: 2, apres: 1, bloquantesAvant: 0, bloquantesApres: 0 },
};

async function simuler(...resultats: SimulationResult[]) {
  for (const r of resultats) mock(api.simulerPlanning).mockResolvedValueOnce(r);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PlanningSimulationPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
  await screen.findByRole("button", { name: MSG_DELAI });
}

const panneau = () => screen.queryByRole("dialog", { name: /^Ajuster / });
const section = () => screen.queryByRole("region", { name: "Suggestions de correction" });
const annulerBouton = () => screen.queryByRole("button", { name: "Annuler le dernier ajustement" });
const corriger = () => fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));

describe("PlanningSimulationPage — suggestions de correction (feature 5)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("Corriger → suggestions dans le panneau → Appliquer → compteur → violation disparue, panneau ouvert → Annuler", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([SUGGESTION]);
    mock(api.ajusterActiviteSimulation).mockResolvedValue(APRES);
    mock(api.annulerAjustementSimulation).mockResolvedValue(AVANT);
    await simuler(AVANT);

    corriger();

    const dialog = panneau()!;
    expect(await within(dialog).findByText(LIBELLE)).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "Suggestions de correction" })).toBeInTheDocument();
    expect(api.fetchSuggestionsCorrection).toHaveBeenCalledWith(1, "sim-1", violationDelai.id, "test-token");

    fireEvent.click(screen.getByRole("button", { name: `Appliquer : ${LIBELLE}` }));

    expect(await screen.findByTestId("evolution-violations")).toHaveTextContent("Violations : 2 → 1 (−1)");
    expect(api.ajusterActiviteSimulation).toHaveBeenCalledWith(1, "sim-1", 3, "real:1", { debut: local(10, 40) }, "test-token");
    expect(screen.queryByRole("button", { name: MSG_DELAI })).not.toBeInTheDocument();
    // La violation corrigée n'existe plus : sa section disparaît, le panneau reste sur sa cible.
    expect(section()).not.toBeInTheDocument();
    expect(panneau()).toHaveAccessibleName("Ajuster Repas — Les Aigles");
    expect((screen.getByLabelText("Heure de début") as HTMLInputElement).value).toBe("10:40");

    fireEvent.click(annulerBouton()!);

    expect(await screen.findByRole("button", { name: MSG_DELAI })).toBeInTheDocument();
    expect(api.annulerAjustementSimulation).toHaveBeenCalledWith(1, "sim-1", "test-token");
  });

  it("critère 3 : aucune suggestion → « Pas de correction simple : ajuster à la main »", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);
    await simuler(AVANT);

    corriger();

    expect(await screen.findByText("Pas de correction simple : ajuster à la main")).toBeInTheDocument();
  });

  it("clic sur une barre du Gantt : panneau sans détail de violation, aucune requête de suggestions", async () => {
    await simuler(AVANT);

    fireEvent.click(screen.getAllByRole("button", { name: "Ajuster Repas — Les Aigles" })[0]);

    expect(panneau()).toBeInTheDocument();
    expect(section()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Replacer les activités/ })).not.toBeInTheDocument();
    expect(api.fetchSuggestionsCorrection).not.toHaveBeenCalled();
  });

  it("le détail suit le changement d'élément dans le sélecteur", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([SUGGESTION]);
    await simuler(AVANT);
    corriger();
    await screen.findByText(LIBELLE);

    fireEvent.change(screen.getByLabelText("Élément à déplacer"), { target: { value: "m:1" } });

    expect(panneau()).toHaveAccessibleName("Ajuster Match n°1 — Les Aigles / Les Loups");
    expect(await screen.findByText(LIBELLE)).toBeInTheDocument();
  });

  it("Replacer appliqué : message du back et compteur, annulable", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);
    mock(api.replacerActivitesEquipe).mockResolvedValue({
      applique: true,
      message: "Activités de Les Aigles replacées (J1) : Repas 11:15 → 10:00",
      simulation: APRES,
    });
    mock(api.annulerAjustementSimulation).mockResolvedValue(AVANT);
    await simuler(AVANT);
    corriger();

    fireEvent.click(screen.getByRole("button", { name: "Replacer les activités de Les Aigles" }));

    expect(await screen.findByTestId("evolution-violations")).toHaveTextContent(
      "Activités de Les Aigles replacées (J1) : Repas 11:15 → 10:00. Violations : 2 → 1 (−1)",
    );
    expect(api.replacerActivitesEquipe).toHaveBeenCalledWith(1, "sim-1", "real:1", 1, "test-token");
    expect(screen.queryByRole("button", { name: MSG_DELAI })).not.toBeInTheDocument();

    fireEvent.click(annulerBouton()!);
    expect(await screen.findByRole("button", { name: MSG_DELAI })).toBeInTheDocument();
  });

  it("Replacer non appliqué : message seul, simulation inchangée, rien à annuler", async () => {
    const message = "Aucune place n'améliore la situation de Les Aigles le J1 : simulation inchangée.";
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);
    mock(api.replacerActivitesEquipe).mockResolvedValue({ applique: false, message, simulation: AVANT });
    await simuler(AVANT);
    corriger();

    fireEvent.click(screen.getByRole("button", { name: "Replacer les activités de Les Aigles" }));

    expect(await screen.findByTestId("evolution-violations")).toHaveTextContent(message);
    expect(screen.getByRole("button", { name: MSG_DELAI })).toBeInTheDocument();
    expect(annulerBouton()).not.toBeInTheDocument();
  });

  it("violation sans suggestion possible (HORS_HORAIRES, sans activité) : pas de section", async () => {
    await simuler(AVANT);

    fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_HORS}` }));

    expect(panneau()).toBeInTheDocument();
    expect(section()).not.toBeInTheDocument();
    expect(api.fetchSuggestionsCorrection).not.toHaveBeenCalled();
  });
});
