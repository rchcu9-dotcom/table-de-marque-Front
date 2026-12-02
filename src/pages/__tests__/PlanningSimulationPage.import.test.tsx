import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import PlanningSimulationPage from "../PlanningSimulationPage";
import type { SimulationResult } from "../../api/planning";

/** Spec planning-import-export-simulation-json (§5). */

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
  exporterSimulationJson: vi.fn(),
  importerSimulation: vi.fn(),
  fetchSuggestionsCorrection: vi.fn(() => Promise.resolve([])),
  replacerActivitesEquipe: vi.fn(),
}));

import * as api from "../../api/planning";
import { ServerError } from "../../api/errors";

const SIMULATION: SimulationResult = {
  id: "sim-importee",
  editionId: 1,
  generatedAt: "2026-12-01T10:00:00.000Z",
  score: { penalty: 0, slack: 0 },
  violations: [],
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
      dateHeure: "2026-05-23T09:00:00.000Z",
      dureeMin: 27,
      is3v3: false,
      poule: "A",
      phase: "BRASSAGE",
    },
  ],
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
  violationsDetail: [],
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PlanningSimulationPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function choisirFichier(contenu: string, nom = "planning.json") {
  const fichier = new File([contenu], nom, { type: "application/json" });
  fireEvent.change(screen.getByTestId("import-simulation-fichier"), {
    target: { files: [fichier] },
  });
}

describe("PlanningSimulationPage — import JSON", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Importer JSON est disponible sans simulation, Exporter JSON non", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Importer JSON" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Exporter JSON" })).toBeDisabled();
  });

  it("envoie le contenu du fichier et affiche la simulation importée", async () => {
    vi.mocked(api.importerSimulation).mockResolvedValue(SIMULATION);
    renderPage();
    choisirFichier(JSON.stringify({ format: "rchc-planning-simulation", version: 1 }));

    await waitFor(() =>
      expect(screen.getByTestId("import-simulation-succes")).toHaveTextContent(
        "Simulation importée : 0 violation(s).",
      ),
    );
    expect(api.importerSimulation).toHaveBeenCalledWith(
      1,
      { format: "rchc-planning-simulation", version: 1 },
      "test-token",
    );
    expect(screen.getByRole("button", { name: "Exporter JSON" })).toBeEnabled();
  });

  it("un JSON illisible est refusé sans appel réseau", async () => {
    renderPage();
    choisirFichier("{ pas du json", "casse.json");
    await waitFor(() =>
      expect(screen.getByTestId("import-simulation-erreur")).toHaveTextContent(
        "« casse.json » n'est pas un JSON valide",
      ),
    );
    expect(api.importerSimulation).not.toHaveBeenCalled();
  });

  it("affiche le refus du back", async () => {
    vi.mocked(api.importerSimulation).mockRejectedValue(
      new ServerError(400, "Fichier de simulation refusé :\nLe fichier concerne l'édition 3, pas l'édition 1."),
    );
    renderPage();
    choisirFichier("{}");
    await waitFor(() =>
      expect(screen.getByTestId("import-simulation-erreur")).toHaveTextContent(
        "pas l'édition 1",
      ),
    );
  });

  it("Exporter JSON télécharge le fichier de la simulation courante", async () => {
    vi.mocked(api.importerSimulation).mockResolvedValue(SIMULATION);
    vi.mocked(api.exporterSimulationJson).mockResolvedValue('{"format":"rchc-planning-simulation"}');
    const createObjectURL = vi.fn(() => "blob:x");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    renderPage();
    choisirFichier("{}");
    await screen.findByTestId("import-simulation-succes");
    fireEvent.click(screen.getByRole("button", { name: "Exporter JSON" }));

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(api.exporterSimulationJson).toHaveBeenCalledWith(1, "sim-importee", "test-token");
    expect(createObjectURL).toHaveBeenCalled();
    click.mockRestore();
  });
});
