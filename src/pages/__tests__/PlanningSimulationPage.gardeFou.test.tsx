import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import PlanningSimulationPage from "../PlanningSimulationPage";
import { etat } from "../../components/admin/nouvelle-saison/__tests__/saison.fixtures";
import { planningSimulationQueryKey } from "../../hooks/usePlanningSimulation";

const mockUseInscriptionSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => mockUseInscriptionSession(),
}));
vi.mock("../../api/planning", () => ({
  simulerPlanning: vi.fn(),
  confirmerPlanning: vi.fn(),
  ajusterSimulation: vi.fn(),
  exporterSimulation: vi.fn(),
}));
vi.mock("../../api/saisonTa", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/saisonTa")>()),
  fetchEtatSaison: vi.fn(),
}));

import * as apiPlanning from "../../api/planning";
import * as apiSaison from "../../api/saisonTa";
const planning = apiPlanning as unknown as Record<string, ReturnType<typeof vi.fn>>;
const saison = apiSaison as unknown as Record<string, ReturnType<typeof vi.fn>>;
const { RefusSaisonError } = apiSaison;

const SIMULATION = {
  id: "sim-1",
  editionId: 2,
  generatedAt: "2026-11-22T10:00:00.000Z",
  score: { penalty: 0, slack: 0 },
  violations: [],
  equipes: [{ ref: "real:1", nom: "A", fictive: false, equipeId: 1 }],
  matches: [],
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: true },
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  qc.setQueryData(planningSimulationQueryKey(2), SIMULATION);
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PlanningSimulationPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("PlanningSimulationPage — garde-fou de saison (B3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "tok",
      edition: { id: 2, etape: "CLOTUREE" },
      isLoading: false,
    });
  });

  it("critère 1 : diagnostic refusant → bandeau au-dessus de Confirmer, avec lien vers l'assistant", async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat());
    renderPage();
    const bandeau = await screen.findByRole("alert", { name: "Garde-fou de saison" });
    expect(bandeau).toHaveTextContent("autre saison");
    expect(screen.getByRole("link", { name: /Préparer la nouvelle saison/ })).toHaveAttribute(
      "href",
      "/admin/nouvelle-saison",
    );
    expect(saison.fetchEtatSaison).toHaveBeenCalledWith(2, "tok");
  });

  it("409 SAISON_TA_* à la confirmation → message et lien, pas d'erreur générique", async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ confirmationAutorisee: true, refus: null }));
    planning.confirmerPlanning.mockRejectedValue(
      new RefusSaisonError(409, {
        code: "SAISON_TA_MATCHS_HORS_SAISON",
        message: "Confirmation refusée : 78 matchs d'une autre saison.",
        details: {},
        lienAssistant: "/admin/nouvelle-saison",
      }),
    );
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));
    const bandeau = await screen.findByRole("alert", { name: "Garde-fou de saison" });
    expect(bandeau).toHaveTextContent("78 matchs d'une autre saison");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("autre erreur de confirmation → message affiché (plus ignorée)", async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ confirmationAutorisee: true, refus: null }));
    planning.confirmerPlanning.mockRejectedValue(new Error("Aucune simulation en cours"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Aucune simulation en cours");
    expect(screen.queryByRole("alert", { name: "Garde-fou de saison" })).not.toBeInTheDocument();
  });
});
