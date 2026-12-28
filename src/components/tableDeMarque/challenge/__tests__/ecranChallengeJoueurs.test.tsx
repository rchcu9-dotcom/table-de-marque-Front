import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { FilChallenge } from "../../../../api/challengeSaisie";
import { _reinitialiserStore } from "../../../../utils/chrono/chronoStore";
import EcranChallenge from "../EcranChallenge";
import { ficheJoueur, file, passageJoueurs } from "./fixturesJoueurs";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md — écran de saisie (intégration, critère 1).

vi.mock("../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../api/challengeSaisie")>()),
  fetchEquipesChallenge: vi.fn(),
  fetchPassageEquipe: vi.fn(),
  fetchFil: vi.fn(),
  fetchClassementProvisoire: vi.fn(),
  fetchParametresChallenge: vi.fn(),
  enregistrerResultatChamp: vi.fn(),
}));
import * as api from "../../../../api/challengeSaisie";

const zoe = ficheJoueur({ taJoueurId: 2, numero: 4, prenom: "Zoé", nom: "Durand" });
const max = ficheJoueur({ taJoueurId: 3, numero: 7, prenom: "Max", nom: "Petit" });
const leo = ficheJoueur({ taJoueurId: 1, numero: 12, prenom: "Léo", nom: "Martin" });

const passageInitial = passageJoueurs({
  joueurs: [zoe, max, leo],
  files: {
    vitesse: file({ ordre: [2, 3, 1], enPiste: 2, suivant: 3, restants: 3 }),
    tir: file({ ordre: [2, 3, 1], enPiste: 2, suivant: 3, restants: 3 }),
    glisse: file({ ordre: [2, 3, 1], enPiste: 2, suivant: 3, restants: 3 }),
  },
});

const filAvecRennes: FilChallenge = {
  source: "CRENEAUX",
  precedente: null,
  enCours: { taEquipeId: 10, nom: "Rennes", debut: "2027-05-22T08:00:00.000Z", fin: null, statut: "EN_COURS", appeleeA: null, termineeA: null },
  suivantes: [],
  toutes: [],
};

function rendre() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <EcranChallenge token="tok" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  _reinitialiserStore();
  vi.mocked(api.fetchEquipesChallenge).mockReset().mockResolvedValue([
    { taEquipeId: 10, nom: "Rennes", challengeA: null, nbGardiens: 0 },
    { taEquipeId: 11, nom: "Brest", challengeA: null, nbGardiens: 0 },
  ]);
  vi.mocked(api.fetchPassageEquipe).mockReset().mockResolvedValue(passageInitial);
  vi.mocked(api.fetchFil).mockReset().mockResolvedValue(filAvecRennes);
  vi.mocked(api.fetchClassementProvisoire).mockReset().mockResolvedValue([]);
  vi.mocked(api.fetchParametresChallenge).mockReset().mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
  vi.mocked(api.enregistrerResultatChamp).mockReset();
});

describe("EcranChallenge : saisie des joueurs de champ", () => {
  it("l'équipe en cours du fil est ouverte par défaut, avec le joueur en piste de l'atelier suggéré", async () => {
    rendre();
    expect(await screen.findByTestId("joueur-en-piste")).toHaveTextContent("#4 Zoé DURAND");
    expect(api.fetchPassageEquipe).toHaveBeenCalledWith(10, "tok");
    expect(screen.getByTestId("fil-equipes")).toBeInTheDocument();
    expect(screen.getByTestId("etape-vitesse")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("joueur-suivant")).toHaveTextContent("#7 Max PETIT");
    expect(screen.getByTestId("liste-passage")).toBeInTheDocument();
    expect(screen.getByTestId("classement-provisoire-vitesse")).toBeInTheDocument();
    expect(screen.getByText("Aucun gardien dans cette équipe.")).toBeInTheDocument();
  });

  it("critère 1 : après Enregistrer, le joueur suivant passe en piste et le bandeau « Annuler » s'affiche", async () => {
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue({
      saisieId: 41,
      passage: passageJoueurs({
        joueurs: [{ ...zoe, vitesse: { statut: "SAISI", saisieId: 41, tempsMs: 14_660 } }, max, leo],
        files: {
          vitesse: file({ ordre: [2, 3, 1], enPiste: 3, suivant: 1, restants: 2 }),
          tir: passageInitial.files!.tir,
          glisse: passageInitial.files!.glisse,
        },
      }),
    });
    rendre();
    await screen.findByTestId("joueur-en-piste");
    fireEvent.click(screen.getByTestId("chrono-toggle-2-vitesse"));
    fireEvent.click(screen.getByTestId("chrono-toggle-2-vitesse"));
    fireEvent.change(screen.getByTestId("chrono-champ-2-vitesse"), { target: { value: "14,66" } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("chrono-enregistrer-2-vitesse"));
    });
    expect(api.enregistrerResultatChamp).toHaveBeenCalledWith(2, "vitesse", { tempsMs: 14_660, source: "MANUEL" }, "tok");
    expect(await screen.findByTestId("bandeau-annulation")).toHaveTextContent("Enregistré : #4 Zoé DURAND · Vitesse : 14,66 s");
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("#7 Max PETIT");
    expect(screen.getByTestId("joueur-suivant")).toHaveTextContent("#12 Léo MARTIN");
  });

  it("l'opérateur peut changer d'atelier à tout moment", async () => {
    rendre();
    await screen.findByTestId("joueur-en-piste");
    fireEvent.click(screen.getByTestId("etape-tir"));
    expect(screen.getByTestId("saisie-tir-2")).toBeInTheDocument();
    expect(screen.getByTestId("classement-provisoire-tir")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("etape-glisse"));
    expect(screen.getByTestId("portes-2")).toBeInTheDocument();
  });

  it("critère 3 : clic sur un joueur de la liste → « Repasser / corriger », puis retour au joueur en piste", async () => {
    rendre();
    await screen.findByTestId("joueur-en-piste");
    fireEvent.click(screen.getByTestId("ligne-passage-1"));
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("Repasser / corriger");
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("#12 Léo MARTIN");
    fireEvent.click(screen.getByTestId("joueur-fin-correction"));
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("#4 Zoé DURAND");
  });

  it("le sélecteur permet d'ouvrir une autre équipe ; ⚙ ouvre les pénalités", async () => {
    rendre();
    await screen.findByTestId("joueur-en-piste");
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "11" } });
    expect(api.fetchPassageEquipe).toHaveBeenCalledWith(11, "tok");
    fireEvent.click(await screen.findByTestId("challenge-parametres"));
    expect(await screen.findByTestId("parametres-challenge")).toBeInTheDocument();
    await screen.findByTestId("penalite-porte");
    expect(api.fetchParametresChallenge).toHaveBeenCalledWith(3, "tok");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByTestId("parametres-challenge")).toBeNull();
  });

  it("back sans bloc joueurs (feature 2 seule) ou fil indisponible : écran gardiens inchangé", async () => {
    vi.mocked(api.fetchFil).mockRejectedValue(new Error("503"));
    vi.mocked(api.fetchPassageEquipe).mockResolvedValue({
      editionId: 3,
      saisieOuverte: true,
      equipe: { taEquipeId: 10, nom: "Rennes" },
      gardiens: [],
      terminable: true,
    });
    rendre();
    await screen.findByRole("option", { name: /Rennes/ });
    expect(api.fetchPassageEquipe).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId("challenge-choix-equipe"), { target: { value: "10" } });
    expect(await screen.findByText("Aucun gardien dans cette équipe.")).toBeInTheDocument();
    expect(screen.queryByTestId("challenge-joueurs")).toBeNull();
    expect(screen.queryByTestId("fil-equipes")).toBeNull();
  });
});
