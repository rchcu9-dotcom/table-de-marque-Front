import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import ParametresSportifsPage from "../ParametresSportifsPage";
import { MESSAGE_FORMULE_FIGEE } from "../../utils/editionRegles";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md : pénalités modifiables dans les paramètres
// sportifs, hors verrou de la formule (elles doivent rester modifiables pendant le tournoi).

const mockSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  EDITION_QUERY_KEY: ["inscription", "edition-courante"],
  useInscriptionSession: () => mockSession(),
}));
vi.mock("../../hooks/useEditionEnPreparation", () => ({
  EDITION_EN_PREPARATION_QUERY_KEY: ["inscription", "edition-en-preparation"],
  useEditionEnPreparation: () => ({ data: null }),
}));
vi.mock("../../api/parametresSportifs", () => ({
  fetchParametresSportifs: vi.fn().mockResolvedValue({
    editionId: 1,
    dureeSurfacageMin: 20,
    dureeMatchPouleMin: 27,
    dureeMatchFinalMin: 33,
    dureeInterMatchMin: null,
    delaiMinActivite: null,
    nbPatinoires: null,
    nbPoules: null,
    nbEquipesParPoule: null,
    nbEquipesQualifieesParPoule: null,
    formatPhaseFinale: null,
    reglesTieBreak: null,
    nbPlacesMax: 16,
  }),
  updateParametresSportifs: vi.fn(),
  fetchEditionJours: vi.fn().mockResolvedValue([]),
  upsertEditionJour: vi.fn(),
  deleteEditionJour: vi.fn(),
  fetchActivitesCatalogue: vi.fn().mockResolvedValue([]),
  createActiviteCatalogue: vi.fn(),
  updateActiviteCatalogue: vi.fn(),
  deleteActiviteCatalogue: vi.fn(),
  fetchCreneauxActivite: vi.fn().mockResolvedValue([]),
  createCreneauActivite: vi.fn(),
  updateCreneauActivite: vi.fn(),
  deleteCreneauActivite: vi.fn(),
}));
vi.mock("../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../api/challengeSaisie")>()),
  fetchParametresChallenge: vi.fn(),
  updateParametresChallenge: vi.fn(),
}));
import * as api from "../../api/challengeSaisie";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={["/admin/parametres-sportifs"]}>
      <QueryClientProvider client={qc}>
        <ParametresSportifsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ParametresSportifsPage : bloc « Pénalités du challenge »", () => {
  beforeEach(() => {
    vi.mocked(api.fetchParametresChallenge).mockReset().mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
    vi.mocked(api.updateParametresChallenge).mockReset().mockResolvedValue({ penalitePorteS: 3, penaliteButS: 5, modifiable: true });
  });

  it("tournoi démarré (formule figée) : les pénalités restent modifiables", async () => {
    mockSession.mockReturnValue({ role: "ORGANISATEUR", token: "tok", edition: { id: 1, etape: "TOURNOI_DEMARRE" }, isLoading: false });
    renderPage();
    const bloc = await screen.findByTestId("parametres-challenge");
    expect(screen.getByRole("status")).toHaveTextContent(MESSAGE_FORMULE_FIGEE);
    expect(api.fetchParametresChallenge).toHaveBeenCalledWith(1, "tok");
    const porte = (await within(bloc).findByTestId("penalite-porte")) as HTMLInputElement;
    expect(porte).not.toBeDisabled();
    fireEvent.change(porte, { target: { value: "3" } });
    await act(async () => {
      fireEvent.click(within(bloc).getByTestId("parametres-enregistrer"));
    });
    expect(api.updateParametresChallenge).toHaveBeenCalledWith(1, { penalitePorteS: 3, penaliteButS: 5 }, "tok");
    expect(screen.queryByRole("dialog")).toBeNull(); // rendu en ligne, pas en fenêtre
  });
});
