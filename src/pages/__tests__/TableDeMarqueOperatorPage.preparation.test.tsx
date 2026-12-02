import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import TableDeMarqueOperatorPage from "../TableDeMarqueOperatorPage";
import type { MatchLiveDetail, MatchLiveEtat } from "../../api/tableDeMarque";
import type { MatchPreparation } from "../../api/tableDeMarquePreparation";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";

// Feature 5 (préparation) dans son emplacement définitif : l'écran opérateur de la
// feature 2. La page s'ouvre directement sur le prochain match (N°29 de la fixture).

vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ role: "TABLE_DE_MARQUE", token: "tok", isLoading: false }),
}));

vi.mock("../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
  annoncerMatch: vi.fn(),
  demarrerMatch: vi.fn(),
  pauserMatch: vi.fn(),
  terminerMatch: vi.fn(),
}));
vi.mock("../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));
vi.mock("../../api/tableDeMarqueAgenda", () => ({ fetchAgendaGlace: vi.fn() }));
vi.mock("../../api/classement", () => ({
  fetchClassementByMatch: vi.fn().mockRejectedValue(new Error("hors poule")),
  fetchClassementByPoule: vi.fn(),
  fetchJ3FinalSquares: vi.fn(),
}));

import * as tdm from "../../api/tableDeMarque";
import * as prepApi from "../../api/tableDeMarquePreparation";
import * as agendaApi from "../../api/tableDeMarqueAgenda";

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

const PREP: MatchPreparation = {
  numMatch: 29,
  equipe1: { connue: true, appeleeAt: null },
  equipe2: { connue: true, appeleeAt: null },
  feuillesVerifiees: false,
  arbitresPresents: false,
  complete: false,
  updatedAt: null,
};

function live(etat: MatchLiveEtat): MatchLiveDetail {
  return {
    matchLive: {
      numMatch: 29,
      etat,
      tempsEcouleSecondes: 0,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: 0,
      score2Cache: 0,
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
    },
    buts: [],
    penalites: [],
  };
}

function renderPage(etat: MatchLiveEtat) {
  mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda2027({ 29: { etat } }));
  mocked(tdm.fetchMatchLive).mockResolvedValue(live(etat));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/table-de-marque"]}>
        <TableDeMarqueOperatorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TableDeMarqueOperatorPage — préparation dans l'écran opérateur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked(tdm.fetchEffectifsMatch).mockResolvedValue({
      equipe1: { equipeId: 10, nom: "Rennes", joueurs: [], coachs: [] },
      equipe2: { equipeId: 20, nom: "Nantes", joueurs: [], coachs: [] },
    });
    mocked(prepApi.fetchMatchPreparation).mockResolvedValue(PREP);
  });

  it("PLANIFIE : encart Préparation, grande carte et « Ouvrir le match », sans « Lancer l'annonce »", async () => {
    renderPage("PLANIFIE");

    const encart = await screen.findByTestId("preparation-29");
    expect(within(encart).getByText("Rennes appelée")).toBeInTheDocument();
    expect(within(encart).getByText("Nantes appelée")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir le match" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lancer l'annonce" })).not.toBeInTheDocument();
    expect(prepApi.fetchMatchPreparation).toHaveBeenCalledWith(29, "tok");
    // Grande carte du prochain match : boutons « Appeler » (feature 5).
    const carte = screen.getByTestId("prochain-match-29");
    await waitFor(() => expect(within(carte).getAllByRole("button", { name: /^Appeler/ })).toHaveLength(2));
  });

  it("Ouvrir le match : appelle annoncer, puis l'écran passe en direct (Démarrer, 00:00)", async () => {
    mocked(tdm.annoncerMatch).mockImplementation(async () => {
      mocked(tdm.fetchMatchLive).mockResolvedValue(live("ANNONCE"));
      return live("ANNONCE").matchLive;
    });
    renderPage("PLANIFIE");

    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir le match" }));

    await waitFor(() => expect(tdm.annoncerMatch).toHaveBeenCalledWith(29, "tok"));
    expect(await screen.findByRole("button", { name: "Démarrer" })).toBeInTheDocument();
    expect(screen.queryByTestId("preparation-29")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ouvrir le match" })).not.toBeInTheDocument();
    expect(within(screen.getByTestId("chrono")).getByText("00:00")).toBeInTheDocument();
  });

  it.each<MatchLiveEtat>(["ANNONCE", "EN_COURS", "EN_PAUSE"])(
    "%s : ni encart Préparation ni bouton « Ouvrir le match »",
    async (etat) => {
      renderPage(etat);

      await screen.findByTestId("mode-en-direct");
      expect(screen.queryByTestId("preparation-29")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Ouvrir le match" })).not.toBeInTheDocument();
    },
  );
});
