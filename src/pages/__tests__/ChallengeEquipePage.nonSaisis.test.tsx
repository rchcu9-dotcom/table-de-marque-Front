import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ChallengeEquipePage from "../ChallengeEquipePage";
import type { ChallengeAttempt, ChallengeEquipeResponse, ChallengeNonSaisi } from "../../api/challenge";

/**
 * Spec challenge-joueurs-sans-saisie-affiches-comme-resultats :
 * un joueur non passé apparaît « Non saisi » dans la liste de son équipe, jamais avec 0 s / 0 pt.
 */

let challengeByEquipe: ChallengeEquipeResponse;

vi.mock("../../hooks/useTeams", () => ({
  useTeams: () => ({ data: [{ id: "rennes", name: "Rennes", logoUrl: null }], isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("../../hooks/useChallengeByEquipe", () => ({
  useChallengeByEquipe: () => ({ data: challengeByEquipe, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeJ1Momentum", () => ({
  useChallengeJ1Momentum: () => ({ data: [], isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeMitraillette", () => ({ useChallengeMitraillette: () => ({ data: undefined }) }));
vi.mock("../../hooks/useChallengeGardienFinales", () => ({
  useChallengeGardienFinales: () => ({ data: undefined, isLoading: false, isError: false }),
}));

const ns = (joueurId: string, joueurName: string, atelierId: string): ChallengeNonSaisi => ({
  joueurId,
  joueurName,
  atelierId,
});

const attempt = (o: Partial<ChallengeAttempt>): ChallengeAttempt => ({
  joueurId: "j1",
  joueurName: "Alice Martin",
  equipeId: "rennes",
  equipeName: "Rennes",
  equipeLogoUrl: null,
  atelierId: "atelier-vitesse",
  atelierLabel: "Vitesse (qualifs)",
  atelierType: "vitesse",
  phase: "Jour 1 - PG",
  attemptDate: "2027-05-15T08:00:00.000Z",
  metrics: { type: "vitesse", tempsMs: 7123 },
  ...o,
});

/** Équipe 2027 vierge : 2 joueurs de champ + 1 gardien, aucune saisie. */
const equipeVierge = (): ChallengeEquipeResponse => ({
  equipeId: "rennes",
  equipeName: "Rennes",
  jour1: [],
  jour3: [],
  autres: [],
  nonSaisis: [
    ns("1", "Alice Martin", "atelier-vitesse"),
    ns("1", "Alice Martin", "atelier-tir"),
    ns("1", "Alice Martin", "atelier-glisse"),
    ns("2", "Bob Durand", "atelier-vitesse"),
    ns("2", "Bob Durand", "atelier-tir"),
    ns("2", "Bob Durand", "atelier-glisse"),
    ns("3", "Gaby Leroy", "atelier-gardien-vitesse"),
    ns("3", "Gaby Leroy", "atelier-gardien-arret"),
  ],
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/challenge/equipe/rennes"]}>
      <Routes>
        <Route path="/challenge/equipe/:teamId" element={<ChallengeEquipePage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => {
  challengeByEquipe = equipeVierge();
});
afterEach(() => cleanup());

describe("ChallengeEquipePage — joueurs non saisis", () => {
  it("CA1 : équipe vierge ⇒ aucun 0 s / 0 pt, tous les joueurs « Non saisi »", () => {
    renderPage();
    expect(screen.queryByText(/0\.00 s/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bonus/)).not.toBeInTheDocument();
    expect(screen.queryAllByTestId(/^challenge-attempt-/)).toHaveLength(0);
    expect(screen.getAllByText("Non saisi")).toHaveLength(8);
    expect(screen.queryByText("Pas de joueur.")).not.toBeInTheDocument();
  });

  it("chaque atelier liste ses joueurs non saisis (champ et gardiens)", () => {
    renderPage();
    [
      "atelier-vitesse-1",
      "atelier-tir-1",
      "atelier-glisse-1",
      "atelier-vitesse-2",
      "atelier-tir-2",
      "atelier-glisse-2",
      "atelier-gardien-vitesse-3",
      "atelier-gardien-arret-3",
    ].forEach((suffixe) => {
      const ligne = screen.getByTestId(`challenge-non-saisi-${suffixe}`);
      expect(within(ligne).getByText("Non saisi")).toBeInTheDocument();
    });
    // La section Gardiens s'affiche même si aucun gardien n'est passé.
    expect(screen.getByRole("heading", { name: "Gardiens" })).toBeInTheDocument();
  });

  it("CA2 : vitesse seule saisie ⇒ résultat en vitesse, « Non saisi » ailleurs", () => {
    challengeByEquipe = {
      ...equipeVierge(),
      jour1: [attempt({ joueurId: "1", joueurName: "Alice Martin", metrics: { type: "vitesse", tempsMs: 7123 } })],
      nonSaisis: equipeVierge().nonSaisis!.filter((n) => !(n.joueurId === "1" && n.atelierId === "atelier-vitesse")),
    };
    renderPage();
    const ligneResultat = screen.getByTestId("challenge-attempt-atelier-vitesse-1-0");
    expect(within(ligneResultat).getByText("7.12 s")).toBeInTheDocument();
    expect(screen.queryByTestId("challenge-non-saisi-atelier-vitesse-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("challenge-non-saisi-atelier-tir-1")).toBeInTheDocument();
    expect(screen.getByTestId("challenge-non-saisi-atelier-glisse-1")).toBeInTheDocument();
  });

  it("les lignes classées précèdent les « Non saisi » dans un même tableau", () => {
    challengeByEquipe = {
      ...equipeVierge(),
      jour1: [attempt({ joueurId: "1", joueurName: "Alice Martin" })],
      nonSaisis: [ns("2", "Bob Durand", "atelier-vitesse")],
    };
    renderPage();
    const table = screen.getAllByTestId("challenge-attempts")[0];
    const lignes = within(table).getAllByRole("row").slice(1); // sans l'en-tête
    expect(lignes.map((l) => l.getAttribute("data-testid"))).toEqual([
      "challenge-attempt-atelier-vitesse-1-0",
      "challenge-non-saisi-atelier-vitesse-2",
    ]);
  });

  it("CA3 : 3 tirs à 0 restent un vrai résultat (pas « Non saisi »)", () => {
    challengeByEquipe = {
      ...equipeVierge(),
      jour1: [
        attempt({
          joueurId: "2",
          joueurName: "Bob Durand",
          atelierId: "atelier-tir",
          atelierType: "tir",
          metrics: { type: "tir", tirs: [0, 0, 0], totalPoints: 0 },
        }),
      ],
      nonSaisis: equipeVierge().nonSaisis!.filter((n) => !(n.joueurId === "2" && n.atelierId === "atelier-tir")),
    };
    renderPage();
    const ligne = screen.getByTestId("challenge-attempt-atelier-tir-2-0");
    expect(within(ligne).getByText(/Dehors: 3/)).toBeInTheDocument();
    expect(screen.queryByTestId("challenge-non-saisi-atelier-tir-2")).not.toBeInTheDocument();
  });

  it("les non saisis sont triés par nom", () => {
    challengeByEquipe = {
      ...equipeVierge(),
      nonSaisis: [ns("2", "Zoé B", "atelier-tir"), ns("1", "Ana A", "atelier-tir")],
    };
    renderPage();
    const ids = screen
      .getAllByTestId(/^challenge-non-saisi-atelier-tir-/)
      .map((el) => el.getAttribute("data-testid"));
    expect(ids).toEqual(["challenge-non-saisi-atelier-tir-1", "challenge-non-saisi-atelier-tir-2"]);
  });

  it("la recherche filtre aussi les non saisis (accents ignorés)", () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText("Recherche joueur/équipe"), { target: { value: "bob" } });
    expect(screen.queryByTestId("challenge-non-saisi-atelier-vitesse-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("challenge-non-saisi-atelier-vitesse-2")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Recherche joueur/équipe"), { target: { value: "zzz" } });
    expect(screen.queryAllByText("Non saisi")).toHaveLength(0);
    expect(screen.getAllByText("Pas de joueur.").length).toBeGreaterThan(0);
  });

  it("back antérieur sans nonSaisis : pas de crash, « Pas de joueur. »", () => {
    const { nonSaisis: _ignore, ...sansChamp } = equipeVierge();
    void _ignore;
    challengeByEquipe = sansChamp;
    renderPage();
    expect(screen.queryAllByText("Non saisi")).toHaveLength(0);
    expect(screen.getAllByText("Pas de joueur.")).toHaveLength(3);
    // Pas de gardien ni de non saisi gardien : section Gardiens masquée.
    expect(screen.queryByRole("heading", { name: "Gardiens" })).not.toBeInTheDocument();
  });

  it("CA4 : gardien passé affiché avec son résultat, pas en « Non saisi »", () => {
    challengeByEquipe = {
      ...equipeVierge(),
      jour1: [
        attempt({
          joueurId: "3",
          joueurName: "Gaby Leroy",
          atelierId: "atelier-gardien-arret",
          atelierType: "gardien_arret",
          phase: "Jour 1 - Gardiens",
          metrics: { type: "gardien_arret", tempsMs: 30000, nbButs: 2, tempsTotal: 40000 },
        }),
      ],
      nonSaisis: equipeVierge().nonSaisis!.filter((n) => n.atelierId !== "atelier-gardien-arret"),
    };
    renderPage();
    expect(within(screen.getByTestId("challenge-attempt-atelier-gardien-arret-3-0")).getByText("30.00 s, arrêts: 2")).toBeInTheDocument();
    expect(screen.queryByTestId("challenge-non-saisi-atelier-gardien-arret-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("challenge-non-saisi-atelier-gardien-vitesse-3")).toBeInTheDocument();
  });
});

// Spec ux-etats-vides-et-microcopie — R5 : icônes d'atelier du bundle, décoratives.
describe("ChallengeEquipePage — icônes d'atelier (R5)", () => {
  it("aucune vignette Google Drive en <img>, icônes alt vide et aria-hidden", () => {
    const { container } = renderPage();

    const srcs = Array.from(container.querySelectorAll("img")).map((i) => i.getAttribute("src") ?? "");
    expect(srcs.some((s) => s.includes("drive.google.com/thumbnail"))).toBe(false);

    const icones = screen.getAllByTestId(/^icone-atelier-/);
    expect(icones.length).toBeGreaterThan(0);
    icones.forEach((i) => {
      expect(i).toHaveAttribute("alt", "");
      expect(i).toHaveAttribute("aria-hidden", "true");
    });
  });
});
