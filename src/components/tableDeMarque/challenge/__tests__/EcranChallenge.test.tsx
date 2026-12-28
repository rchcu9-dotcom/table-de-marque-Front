import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EcranChallenge from "../EcranChallenge";

vi.mock("../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../api/challengeSaisie")>()),
  fetchEquipesChallenge: vi.fn(),
  fetchPassageEquipe: vi.fn(),
}));
import * as api from "../../../../api/challengeSaisie";

const A_PASSER = { statut: "A_PASSER", tempsMs: null, saisieId: null } as const;
const gardien = {
  taJoueurId: 1,
  numero: 1,
  prenom: "Léo",
  nom: "Martin",
  ateliers: { gardien_gammes: A_PASSER, gardien_vitesse: A_PASSER },
  absent: false,
  statut: "A_PASSER" as const,
};

function rendre() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <EcranChallenge token="tok" />
    </QueryClientProvider>,
  );
}

describe("EcranChallenge (onglet Challenge de la table de marque)", () => {
  beforeEach(() => {
    vi.mocked(api.fetchEquipesChallenge).mockReset().mockResolvedValue([
      { taEquipeId: 10, nom: "Rennes", challengeA: "2027-05-22T07:00:00.000Z", nbGardiens: 2 },
      { taEquipeId: 11, nom: "Brest", challengeA: null, nbGardiens: 0 },
    ]);
    vi.mocked(api.fetchPassageEquipe).mockReset();
  });

  it("liste les équipes avec heure de challenge et nombre de gardiens", async () => {
    rendre();
    expect(await screen.findByRole("option", { name: "09:00 · Rennes · 2 gardien(s)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Brest · 0 gardien(s)" })).toBeInTheDocument();
    expect(api.fetchEquipesChallenge).toHaveBeenCalledWith("tok");
    expect(api.fetchPassageEquipe).not.toHaveBeenCalled();
  });

  it("choisir une équipe affiche les fiches de ses gardiens", async () => {
    vi.mocked(api.fetchPassageEquipe).mockResolvedValue({
      editionId: 3,
      saisieOuverte: true,
      equipe: { taEquipeId: 10, nom: "Rennes" },
      gardiens: [gardien],
      terminable: false,
    });
    rendre();
    await screen.findByRole("option", { name: /Rennes/ });
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "10" } });
    expect(await screen.findByTestId("fiche-gardien-1")).toHaveTextContent("Léo MARTIN");
    expect(api.fetchPassageEquipe).toHaveBeenCalledWith(10, "tok");
    expect(screen.queryByTestId("challenge-saisie-fermee")).toBeNull();
  });

  it("tournoi non démarré : bandeau « saisie non ouverte » et chronos désactivés", async () => {
    vi.mocked(api.fetchPassageEquipe).mockResolvedValue({
      editionId: 3,
      saisieOuverte: false,
      equipe: { taEquipeId: 10, nom: "Rennes" },
      gardiens: [gardien],
      terminable: false,
    });
    rendre();
    await screen.findByRole("option", { name: /Rennes/ });
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "10" } });
    expect(await screen.findByTestId("challenge-saisie-fermee")).toBeInTheDocument();
    expect(screen.getByTestId("chrono-toggle-1-gardien_gammes")).toBeDisabled();
  });

  it("équipe sans gardien : message dédié", async () => {
    vi.mocked(api.fetchPassageEquipe).mockResolvedValue({
      editionId: 3,
      saisieOuverte: true,
      equipe: { taEquipeId: 11, nom: "Brest" },
      gardiens: [],
      terminable: true,
    });
    rendre();
    await screen.findByRole("option", { name: /Brest/ });
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "11" } });
    expect(await screen.findByText("Aucun gardien dans cette équipe.")).toBeInTheDocument();
  });

  it("erreurs : équipes puis passage indisponibles (ex. 503 table absente)", async () => {
    vi.mocked(api.fetchEquipesChallenge).mockRejectedValueOnce(new Error("La saisie du challenge est indisponible"));
    rendre();
    expect(await screen.findByText("La saisie du challenge est indisponible")).toBeInTheDocument();
  });

  it("erreur du passage affichée", async () => {
    vi.mocked(api.fetchPassageEquipe).mockRejectedValue(new Error("Équipe 10 introuvable."));
    rendre();
    await screen.findByRole("option", { name: /Rennes/ });
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "10" } });
    expect(await screen.findByText("Équipe 10 introuvable.")).toBeInTheDocument();
  });
});
