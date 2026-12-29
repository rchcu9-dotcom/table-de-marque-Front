import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../../api/tableDeMarque", () => ({
  annoncerMatch: vi.fn(),
  demarrerMatch: vi.fn(),
  pauserMatch: vi.fn(),
  terminerMatch: vi.fn(),
  fetchMatchLive: vi.fn(),
}));
import * as api from "../../../api/tableDeMarque";
import MatchStateControls from "../MatchStateControls";
import ScoreBoard from "../ScoreBoard";
import { detail, penalite } from "../../../utils/__tests__/saisie.fixture";

// Alerte « chrono arrêté avant 90 % » au moment de terminer (spec §2.5), et affichage des
// durées de pénalité en secondes sur la page publique (ScoreBoard).

const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function rendre(avantTerminer?: () => string | null) {
  render(
    <QueryClientProvider client={qc()}>
      <MatchStateControls numMatch={1} etat="EN_PAUSE" token="tok" avantTerminer={avantTerminer} />
    </QueryClientProvider>,
  );
}

describe("MatchStateControls — avantTerminer", () => {
  let confirm: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.clearAllMocks();
    (api.terminerMatch as ReturnType<typeof vi.fn>).mockResolvedValue({});
    confirm = vi.spyOn(window, "confirm");
  });
  afterEach(() => confirm.mockRestore());

  it("sans prop : comportement inchangé, aucune confirmation", async () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    await waitFor(() => expect(api.terminerMatch).toHaveBeenCalledWith(1, "tok"));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("aucune alerte (null) : termine sans confirmation", async () => {
    rendre(() => null);
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    await waitFor(() => expect(api.terminerMatch).toHaveBeenCalled());
    expect(confirm).not.toHaveBeenCalled();
  });

  it("alerte : confirmation avec le message ; refus → pas d'appel", () => {
    confirm.mockReturnValue(false);
    rendre(() => "Chrono arrêté à 20:00 sur 27:00 (74 %), avant 90 % du temps réglementaire.");
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    expect(confirm).toHaveBeenCalledWith(
      "Chrono arrêté à 20:00 sur 27:00 (74 %), avant 90 % du temps réglementaire.\n\nTerminer le match quand même ?",
    );
    expect(api.terminerMatch).not.toHaveBeenCalled();
  });

  it("alerte : confirmation acceptée → termine", async () => {
    confirm.mockReturnValue(true);
    rendre(() => "avant 90 %");
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    await waitFor(() => expect(api.terminerMatch).toHaveBeenCalledWith(1, "tok"));
  });

  it("les autres actions ne consultent pas avantTerminer", async () => {
    const avant = vi.fn(() => "x");
    rendre(avant);
    fireEvent.click(screen.getByRole("button", { name: "Reprendre" }));
    await waitFor(() => expect(api.demarrerMatch).toHaveBeenCalled());
    expect(avant).not.toHaveBeenCalled();
  });
});

describe("ScoreBoard — pénalités en cours (page publique)", () => {
  it("durée affichée depuis dureeSecondes (1 min 30, 1 min)", async () => {
    (api.fetchMatchLive as ReturnType<typeof vi.fn>).mockResolvedValue(
      detail("EN_COURS", {
        penalites: [
          penalite(1, { dureeSecondes: 90, typePenaliteCode: "majeure" }),
          penalite(2, { dureeSecondes: 60 }),
          penalite(3, { dureeSecondes: 600, active: false }),
        ],
      }),
    );
    render(
      <QueryClientProvider client={qc()}>
        <ScoreBoard numMatch={29} equipe1Nom="Rennes" equipe2Nom="Nantes" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/1 min 30 — majeure/)).toBeInTheDocument();
    expect(screen.getByText(/^1 min — mineure/)).toBeInTheDocument();
    expect(screen.queryByText(/10 min/)).not.toBeInTheDocument();
  });
});
