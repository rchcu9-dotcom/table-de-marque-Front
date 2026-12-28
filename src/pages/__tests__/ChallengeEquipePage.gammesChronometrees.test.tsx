import "@testing-library/jest-dom/vitest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ChallengeEquipePage from "../ChallengeEquipePage";
import type { ChallengeAttempt, ChallengeEquipeResponse } from "../../api/challenge";

// Spec challenge-saisie-j1-ateliers-gardiens §1 : « Arrêt gardien » devient « Gammes chronométrées »,
// le nombre de buts migre vers la mitraillette J2.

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

const gammes = (nbButs: number): ChallengeAttempt => ({
  joueurId: "3",
  joueurName: "Gaby Leroy",
  equipeId: "rennes",
  equipeName: "Rennes",
  equipeLogoUrl: null,
  atelierId: "atelier-gardien-arret",
  atelierLabel: "Gammes chronométrées",
  atelierType: "gardien_arret",
  phase: "Jour 1 - Gardiens",
  attemptDate: "2027-05-22T08:00:00.000Z",
  metrics: { type: "gardien_arret", tempsMs: 21340, nbButs, tempsTotal: nbButs ? 31340 : 0 },
});

const rendre = () =>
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

describe("ChallengeEquipePage — gammes chronométrées", () => {
  it("titre « Gammes chronométrées », plus d'« Arrêt Gardien »", () => {
    challengeByEquipe = { equipeId: "rennes", equipeName: "Rennes", jour1: [gammes(0)], jour3: [], autres: [], nonSaisis: [] };
    rendre();
    expect(screen.getAllByText("Gammes chronométrées").length).toBeGreaterThan(0);
    expect(screen.queryByText("Arrêt Gardien")).not.toBeInTheDocument();
  });

  it("2027 (sans buts au J1) : seul le temps est affiché", () => {
    challengeByEquipe = { equipeId: "rennes", equipeName: "Rennes", jour1: [gammes(0)], jour3: [], autres: [], nonSaisis: [] };
    rendre();
    expect(within(screen.getByTestId("challenge-attempt-atelier-gardien-arret-3-0")).getByText("21.34 s")).toBeInTheDocument();
  });

  it("historique avec buts : le détail des arrêts reste affiché", () => {
    challengeByEquipe = { equipeId: "rennes", equipeName: "Rennes", jour1: [gammes(2)], jour3: [], autres: [], nonSaisis: [] };
    rendre();
    expect(within(screen.getByTestId("challenge-attempt-atelier-gardien-arret-3-0")).getByText("21.34 s, arrêts: 2")).toBeInTheDocument();
  });
});
